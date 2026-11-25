import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { calcularAniversarioReajuste } from "@pinciara/shared";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { calcularValorReajustado } from "../../src/contratos/reajustes/reajuste-calculo.js";
import { criarPrimeiroGestor } from "../../src/nucleo/usuarios/criar-gestor.js";
import { criarBanco, fecharPool, obterUrlBancoTeste } from "../../src/shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../src/shared-kernel/banco.module.js";
import { RELOGIO_TOKEN } from "../../src/shared-kernel/relogio.js";

function carregarEnvRaiz(): void {
  const caminhoEnv = resolve(process.cwd(), "../../.env");
  const caminhoEnvAtual = resolve(process.cwd(), ".env");
  const alvo = existsSync(caminhoEnv) ? caminhoEnv : caminhoEnvAtual;
  if (existsSync(alvo) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(alvo);
  }
}

carregarEnvRaiz();

describe("3.3 — Índices econômicos, reajuste com meio-centavo, proteção deflação e 29/02 -> 28/02", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
    await sql`UPDATE public.modulos_ativos SET ativo = true, ativado_em = now(), desativado_em = NULL`.execute(
      db,
    );
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("aplica 10% sobre R$ 1.000,00 = R$ 1.100,00, bloqueia deflação por padrão, trata 29/02 e projeta 60 dias nos 4 índices", async () => {
    expect(calcularAniversarioReajuste("2024-02-29", 2026)).toBe("2026-02-28");
    // Meio centavo exato: 1010 * 500 pb = 50,5 -> 51 => 1061
    expect(calcularValorReajustado(1010n, 500).aluguelReajustadoCentavos).toBe(1061n);
    // Deflação permitida explicitamente
    expect(
      calcularValorReajustado(100000n, -500, { permitirDeflacao: true }).aluguelReajustadoCentavos,
    ).toBe(95000n);

    await criarPrimeiroGestor(db, {
      nome: "Gestor Reajuste",
      email: "gestor@reajuste.local",
      senha: "SenhaGestor!2026",
    });

    const relogioFixo = { agora: () => new Date("2026-01-15T15:00:00.000Z") };

    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(BANCO_KYSELY)
      .useValue(db)
      .overrideProvider(RELOGIO_TOKEN)
      .useValue(relogioFixo)
      .compile();

    const app = modulo.createNestApplication();
    configurarAplicacaoNest(app);
    await app.init();

    try {
      const srv = app.getHttpServer();
      const ag = request.agent(srv);
      const login = await ag
        .post("/api/v1/auth/login")
        .send({ email: "gestor@reajuste.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      // Setup proprietário, imóvel e inquilino
      const resProp = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Dono Reajuste",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0001",
        papel_principal: "proprietario",
      });
      const propId = resProp.body.id as number;

      const resImovel = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Reajuste",
          numero: "100",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: propId, cota_pb: 10000 }],
        });
      const imovelId = resImovel.body.id as number;

      const listas = await ag.get("/api/v1/listas/portais_origem");
      const portalId = (listas.body.dados[0]?.id as number | undefined) ?? 1;

      const resInq = await ag
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "Inquilino Reajuste",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0002",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
        });
      const inqId = resInq.body.id as number;

      // 1. Cadastra índices econômicos nos 4 índices
      for (const [indice, comp, variacao_pb] of [
        ["IGP-M", "2026-02", 1000],
        ["IPCA", "2026-02", 450],
        ["IVAR", "2026-02", 500],
        ["INPC", "2026-02", -300],
      ] as const) {
        const resIdx = await ag
          .post("/api/v1/indices-economicos")
          .set("X-CSRF-Token", csrf)
          .send({ indice, competencia: comp, variacao_pb });
        expect(resIdx.status).toBe(201);
      }

      const listaIdx = await ag.get("/api/v1/indices-economicos");
      expect(listaIdx.status).toBe(200);
      expect(listaIdx.body.total).toBe(4);

      // Contrato 1: R$ 1.000,00 com data_base 2024-02-29 (aniversário em 2026-02-28 -> dentro de 60 dias de 2026-01-15!)
      const criarAtivar = async (
        inicio: string,
        fim: string,
        dataBase: string,
        aluguel: string,
        indice: "IGP-M" | "IPCA" | "IVAR" | "INPC",
      ) => {
        const r = await ag
          .post("/api/v1/contratos")
          .set("X-CSRF-Token", csrf)
          .send({
            imovel_id: imovelId,
            inicio,
            fim,
            data_base: dataBase,
            dia_vencimento: 10,
            aluguel_centavos: aluguel,
            indice_reajuste: indice,
            inquilinos: [{ pessoa_id: inqId, cota_pb: 10000 }],
          });
        expect(r.status).toBe(201);
        const ativ = await ag
          .post(`/api/v1/contratos/${r.body.id}/ativar`)
          .set("X-CSRF-Token", csrf)
          .send({});
        expect(ativ.status).toBe(200);
        return r.body.id as number;
      };

      const ctIgpm = await criarAtivar("2024-02-29", "2027-02-28", "2024-02-29", "100000", "IGP-M");
      const ctIpca = await criarAtivar("2025-05-10", "2027-05-09", "2025-05-10", "200000", "IPCA");
      const ctIvar = await criarAtivar("2025-02-10", "2027-02-09", "2025-02-10", "1001", "IVAR");
      const ctInpc = await criarAtivar("2025-02-20", "2027-02-19", "2025-02-20", "150000", "INPC");

      // Projeção /contratos/a-reajustar?horizonte=60 a partir de 2026-01-15 (até 2026-03-16):
      // inclui ctIgpm (2026-02-28), ctIvar (2026-02-10) e ctInpc (2026-02-20); exclui ctIpca (2026-05-10)
      const resProj = await ag.get("/api/v1/contratos/a-reajustar?horizonte=60");
      expect(resProj.status).toBe(200);
      const idsProj = (resProj.body.dados as Array<{ contrato_id: number }>).map(
        (d) => d.contrato_id,
      );
      expect(idsProj).toContain(ctIgpm);
      expect(idsProj).toContain(ctIvar);
      expect(idsProj).toContain(ctInpc);
      expect(idsProj).not.toContain(ctIpca);
      const itemBissexto = (
        resProj.body.dados as Array<{ contrato_id: number; proximo_aniversario: string }>
      ).find((d) => d.contrato_id === ctIgpm);
      expect(itemBissexto?.proximo_aniversario).toBe("2026-02-28");

      // Reajuste IGP-M 10% sobre R$ 1.000,00 = R$ 1.100,00
      const resReajIgpm = await ag
        .post(`/api/v1/contratos/${ctIgpm}/reajustes`)
        .set("X-CSRF-Token", csrf)
        .send({ competencia: "2026-02", indice: "IGP-M" });
      expect(resReajIgpm.status).toBe(201);
      expect(resReajIgpm.body.aluguel_anterior_centavos).toBe("100000");
      expect(resReajIgpm.body.aluguel_reajustado_centavos).toBe("110000");
      expect(resReajIgpm.body.deflacao_bloqueada).toBe(false);

      // Contrato reflete novo aluguel no GET
      const ctAtual = await ag.get(`/api/v1/contratos/${ctIgpm}`);
      expect(ctAtual.body.aluguel_centavos).toBe("110000");

      // Repetir reajuste mesma competência -> 422
      const resDupReaj = await ag
        .post(`/api/v1/contratos/${ctIgpm}/reajustes`)
        .set("X-CSRF-Token", csrf)
        .send({ competencia: "2026-02", indice: "IGP-M" });
      expect(resDupReaj.status).toBe(422);

      // Teste meio centavo: 1001 centavos * 5% (500 pb) = 1001 * 10500 / 10000 = 1051,05 -> 1051
      // E 1010 * 500/10000 = 1060,5 -> 1061 (arredondamento meio centavo para cima!)
      // Testando 1001 com +5% = 1051; testando IPCA 4.5% sobre 200000 = 209000
      const resReajIpca = await ag
        .post(`/api/v1/contratos/${ctIpca}/reajustes`)
        .set("X-CSRF-Token", csrf)
        .send({ competencia: "2026-02", indice: "IPCA" });
      expect(resReajIpca.status).toBe(201);
      expect(resReajIpca.body.aluguel_reajustado_centavos).toBe("209000");

      const resReajIvar = await ag
        .post(`/api/v1/contratos/${ctIvar}/reajustes`)
        .set("X-CSRF-Token", csrf)
        .send({ competencia: "2026-02", indice: "IVAR" });
      expect(resReajIvar.status).toBe(201);
      expect(resReajIvar.body.aluguel_reajustado_centavos).toBe("1051");

      // Teste meio centavo exato + proteção contra deflação:
      // INPC -3% sobre R$ 1.500,00 -> mantém R$ 1.500,00 e marca deflacao_bloqueada: true
      const resReajInpc = await ag
        .post(`/api/v1/contratos/${ctInpc}/reajustes`)
        .set("X-CSRF-Token", csrf)
        .send({ competencia: "2026-02", indice: "INPC" });
      expect(resReajInpc.status).toBe(201);
      expect(resReajInpc.body.aluguel_reajustado_centavos).toBe("150000");
      expect(resReajInpc.body.deflacao_bloqueada).toBe(true);
    } finally {
      await app.close();
    }
  });
});
