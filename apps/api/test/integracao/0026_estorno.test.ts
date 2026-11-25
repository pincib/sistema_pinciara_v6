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
import { semearIrrfTeste } from "../helpers/irrf-fixture.js";

function carregarEnvRaiz(): void {
  const caminhoEnv = resolve(process.cwd(), "../../.env");
  const caminhoEnvAtual = resolve(process.cwd(), ".env");
  const alvo = existsSync(caminhoEnv) ? caminhoEnv : caminhoEnvAtual;
  if (existsSync(alvo) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(alvo);
  }
}

carregarEnvRaiz();

describe("4.5 — Estorno de baixa (preserva histórico, volta aberta/atrasada e grava inverso no razão)", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
    await sql`UPDATE public.modulos_ativos SET ativo = true, ativado_em = now(), desativado_em = NULL`.execute(
      db,
    );
    await semearIrrfTeste(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("estorna baixa preservando registro, volta cobrança para atrasada/aberta conforme vencimento e zera saldo do razão", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Estorno",
      email: "gestor@estorno.local",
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
        .send({ email: "gestor@estorno.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const resProp = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Proprietario Estorno",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0030",
        papel_principal: "proprietario",
      });
      const propId = resProp.body.id as number;

      const resImovel = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Estorno",
          numero: "200",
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
          nome: "Inquilino Estorno",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0031",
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

      // Competência vencida (2026-04) e competência futura (2026-12)
      await ag
        .post("/api/v1/financeiro/competencias/2026-04/gerar-cobrancas")
        .set("X-CSRF-Token", csrf)
        .send({});
      await ag
        .post("/api/v1/financeiro/competencias/2026-12/gerar-cobrancas")
        .set("X-CSRF-Token", csrf)
        .send({});

      const listaAbr = await ag.get("/api/v1/financeiro/cobrancas?competencia=2026-04");
      const cobAbrId = listaAbr.body.dados[0].id as number;

      const listaDez = await ag.get("/api/v1/financeiro/cobrancas?competencia=2026-12");
      const cobDezId = listaDez.body.dados[0].id as number;

      // Baixa com excedente na cobrança vencida
      const baixaAbr = await ag
        .post(`/api/v1/financeiro/cobrancas/${cobAbrId}/baixas`)
        .set("X-CSRF-Token", csrf)
        .send({
          dataPagamento: "2026-04-10",
          valorPagoCentavos: "105000",
          forma: "pix",
        });
      expect(baixaAbr.status).toBe(201);
      const baixaAbrId = baixaAbr.body.id as number;

      // Motivo curto recusado (400)
      const motivoCurto = await ag
        .post(`/api/v1/financeiro/baixas/${baixaAbrId}/estorno`)
        .set("X-CSRF-Token", csrf)
        .send({ motivo: "ab" });
      expect(motivoCurto.status).toBe(400);

      // Estorno válido na cobrança de vencimento passado -> status volta para "atrasada"
      const estornoAbr = await ag
        .post(`/api/v1/financeiro/baixas/${baixaAbrId}/estorno`)
        .set("X-CSRF-Token", csrf)
        .send({ motivo: "Lançamento em contrato incorreto" });
      expect(estornoAbr.status).toBe(200);
      expect(estornoAbr.body.status).toBe("estornada");
      expect(estornoAbr.body.motivo_estorno).toBe("Lançamento em contrato incorreto");

      const cobAbrDepois = await ag.get(`/api/v1/financeiro/cobrancas/${cobAbrId}`);
      expect(cobAbrDepois.body.status).toBe("atrasada");
      expect(cobAbrDepois.body.baixas).toHaveLength(1);
      expect(cobAbrDepois.body.baixas[0].status).toBe("estornada");

      // Segundo estorno na mesma baixa falha (422)
      const duplo = await ag
        .post(`/api/v1/financeiro/baixas/${baixaAbrId}/estorno`)
        .set("X-CSRF-Token", csrf)
        .send({ motivo: "Tentativa duplicada" });
      expect(duplo.status).toBe(422);

      // Saldo do razão voltou a zero com linha inversa "estorno"
      const razao = await sql<{
        tipo: string;
        valor_centavos: bigint;
        saldo_acumulado_centavos: bigint;
      }>`
        SELECT tipo, valor_centavos, saldo_acumulado_centavos FROM public.razao ORDER BY seq ASC
      `.execute(db);
      expect(razao.rows).toHaveLength(2);
      expect(razao.rows[1]?.tipo).toBe("estorno");
      expect(razao.rows[1]?.valor_centavos).toBe(-105000n);
      expect(razao.rows[1]?.saldo_acumulado_centavos).toBe(0n);

      // Crédito gerado pelo excedente foi marcado como estornado
      const credito = await sql<{ status: string }>`
        SELECT status FROM public.creditos_contrato WHERE baixa_origem_id = ${baixaAbrId}
      `.execute(db);
      expect(credito.rows[0]?.status).toBe("estornado");

      // Baixa + estorno em cobrança de vencimento futuro -> volta para "aberta" e permite nova baixa
      const baixaDez = await ag
        .post(`/api/v1/financeiro/cobrancas/${cobDezId}/baixas`)
        .set("X-CSRF-Token", csrf)
        .send({
          dataPagamento: "2026-11-17",
          valorPagoCentavos: "100000",
          forma: "ted",
        });
      expect(baixaDez.status).toBe(201);

      const estornoDez = await ag
        .post(`/api/v1/financeiro/baixas/${baixaDez.body.id}/estorno`)
        .set("X-CSRF-Token", csrf)
        .send({ motivo: "Comprovante cancelado" });
      expect(estornoDez.status).toBe(200);

      const cobDezDepois = await ag.get(`/api/v1/financeiro/cobrancas/${cobDezId}`);
      expect(cobDezDepois.body.status).toBe("aberta");

      const novaBaixaDez = await ag
        .post(`/api/v1/financeiro/cobrancas/${cobDezId}/baixas`)
        .set("X-CSRF-Token", csrf)
        .send({
          dataPagamento: "2026-11-17",
          valorPagoCentavos: "100000",
          forma: "pix",
        });
      expect(novaBaixaDez.status).toBe(201);
    } finally {
      await app.close();
    }
  });
});
