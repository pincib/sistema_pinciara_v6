import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { criarPrimeiroGestor } from "../../src/nucleo/usuarios/criar-gestor.js";
import { criarBanco, fecharPool, obterUrlBancoTeste } from "../../src/shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../src/shared-kernel/banco.module.js";

function carregarEnvRaiz(): void {
  const caminhoEnv = resolve(process.cwd(), "../../.env");
  const caminhoEnvAtual = resolve(process.cwd(), ".env");
  const alvo = existsSync(caminhoEnv) ? caminhoEnv : caminhoEnvAtual;
  if (existsSync(alvo) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(alvo);
  }
}

carregarEnvRaiz();

describe("4.3 — GET /financeiro/encargos/simulacao (somente leitura)", () => {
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

  it("simula multa 2% e juros 1% a.m. sem gravar no banco e valida erros", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Encargos",
      email: "gestor@encargos.local",
      senha: "SenhaGestor!2026",
    });

    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(BANCO_KYSELY)
      .useValue(db)
      .compile();

    const app = modulo.createNestApplication();
    configurarAplicacaoNest(app);
    await app.init();

    try {
      const srv = app.getHttpServer();
      const ag = request.agent(srv);
      const login = await ag
        .post("/api/v1/auth/login")
        .send({ email: "gestor@encargos.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const resProp = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Proprietário Encargo",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0010",
        papel_principal: "proprietario",
      });
      const propId = resProp.body.id as number;

      const resImovel = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Encargo",
          numero: "50",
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
          nome: "Inquilino Encargo",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0011",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
        });
      const inqId = resInq.body.id as number;

      const resCt = await ag
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          inicio: "2026-04-01",
          fim: "2027-03-31",
          dia_vencimento: 10,
          aluguel_centavos: "100000",
          inquilinos: [{ pessoa_id: inqId, cota_pb: 10000 }],
        });
      const ctId = resCt.body.id as number;
      await ag.post(`/api/v1/contratos/${ctId}/ativar`).set("X-CSRF-Token", csrf).send({});

      const gerar = await ag
        .post("/api/v1/financeiro/competencias/2026-04/gerar-cobrancas")
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(gerar.status).toBe(200);
      expect(gerar.body.criadas).toBe(1);

      const lista = await ag.get("/api/v1/financeiro/cobrancas?competencia=2026-04");
      expect(lista.status).toBe(200);
      const cobrancaId = lista.body.dados[0].id as number;

      const sim10d = await ag.get(
        `/api/v1/financeiro/encargos/simulacao?cobrancaId=${cobrancaId}&dataPagamento=2026-04-20`,
      );
      expect(sim10d.status).toBe(200);
      expect(sim10d.body).toMatchObject({
        cobranca_id: cobrancaId,
        vencimento_efetivo: "2026-04-10",
        data_pagamento: "2026-04-20",
        dias_atraso: 10,
        valor_nominal_centavos: "100000",
        multa_centavos: "2000",
        juros_centavos: "333",
        total_devido_centavos: "102333",
      });

      const simNoDia = await ag.get(
        `/api/v1/financeiro/encargos/simulacao?cobrancaId=${cobrancaId}&dataPagamento=2026-04-10`,
      );
      expect(simNoDia.status).toBe(200);
      expect(simNoDia.body).toMatchObject({
        dias_atraso: 0,
        multa_centavos: "0",
        juros_centavos: "0",
        total_devido_centavos: "100000",
      });

      const simAntes = await ag.get(
        `/api/v1/financeiro/encargos/simulacao?cobrancaId=${cobrancaId}&dataPagamento=2026-04-05`,
      );
      expect(simAntes.status).toBe(200);
      expect(simAntes.body.total_devido_centavos).toBe("100000");

      // Verifica que simulação não alterou versão ou status no banco
      const cobrancaBanco = await db
        .selectFrom("cobrancas")
        .select(["status", "versao"])
        .where("id", "=", cobrancaId)
        .executeTakeFirstOrThrow();
      expect(cobrancaBanco.status).toBe("aberta");
      expect(cobrancaBanco.versao).toBe(1);

      const naoEncontrada = await ag.get(
        "/api/v1/financeiro/encargos/simulacao?cobrancaId=999999&dataPagamento=2026-04-20",
      );
      expect(naoEncontrada.status).toBe(404);
    } finally {
      await app.close();
    }
  });
});
