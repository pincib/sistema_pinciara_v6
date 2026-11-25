import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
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

describe("8.5 — Indicadores agregados (totais exatos em centavos/pb, comparação e benchmark 2.000 imóveis <= 300ms)", () => {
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

  it("calcula indicadores financeiros/comerciais/administrativos exatos à mão e responde <= 300ms com 2.000 imóveis", async () => {
    const agoraFixo = new Date("2026-11-20T14:00:00.000Z");

    await criarPrimeiroGestor(db, {
      nome: "Gestor Indicadores",
      email: "gestor@ind.local",
      senha: "SenhaGestor!2026",
    });

    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(BANCO_KYSELY)
      .useValue(db)
      .overrideProvider(RELOGIO_TOKEN)
      .useValue({ agora: () => new Date(agoraFixo.getTime()) })
      .compile();

    const app = modulo.createNestApplication();
    configurarAplicacaoNest(app);
    await app.init();

    try {
      const srv = app.getHttpServer();
      const ag = request.agent(srv);
      const login = await ag
        .post("/api/v1/auth/login")
        .send({ email: "gestor@ind.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      // Cenário semeado calculado à mão:
      // Proprietário + 2 imóveis + 1 contrato ativo + 1 pagamento + 1 atraso (20% = 2000 pb)
      const prop = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Prop Ind",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0901",
        papel_principal: "proprietario",
      });
      const imov1 = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Ind 1",
          numero: "1",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: prop.body.id, cota_pb: 10000 }],
        });
      const imov2 = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Ind 2",
          numero: "2",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: prop.body.id, cota_pb: 10000 }],
        });

      const listas = await ag.get("/api/v1/listas/portais_origem");
      const portalId = listas.body.dados[0].id as number;
      const inq = await ag
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "Inq Ind",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0902",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imov1.body.id, portal_origem_id: portalId },
        });

      const ct = await ag
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imov1.body.id,
          tipo_locacao: "residencial",
          inicio: "2026-10-01",
          fim: "2027-09-30",
          aluguel_centavos: "80000",
          taxa_adm_pb: 1000,
          dia_vencimento: 5,
          indice_reajuste: "IPCA",
          multa_rescisao_meses: 3,
          inquilinos: [{ pessoa_id: inq.body.id, cota_pb: 10000 }],
        });
      await ag.post(`/api/v1/contratos/${ct.body.id}/ativar`).set("X-CSRF-Token", csrf).send({});

      // Inserir 2 cobranças em 2026-11: uma paga de R$ 800,00 (80000) + baixa no prazo, e uma atrasada de R$ 200,00 (20000) -> 20% = 2000 pb!
      const cobs = await sql<{ id: number }>`
        INSERT INTO public.cobrancas (
          contrato_id, competencia, vencimento_base, vencimento_efetivo,
          valor_nominal_centavos, pro_rata, dias_vigencia, dias_mes, status
        ) VALUES
        (${ct.body.id}, '2026-11', '2026-11-05', '2026-11-05', 80000, false, 30, 30, 'paga'),
        (${ct.body.id}, '2026-10', '2026-11-10', '2026-11-10', 20000, false, 30, 30, 'atrasada')
        RETURNING id
      `.execute(db);
      const cobPagaId = cobs.rows[0]?.id as number;
      await sql`
        INSERT INTO public.baixas (
          cobranca_id, data_pagamento, forma, valor_nominal_centavos, multa_centavos,
          juros_centavos, total_devido_centavos, valor_pago_centavos, excedente_centavos
        ) VALUES (
          ${cobPagaId}, '2026-11-05', 'pix', 80000, 0, 0, 80000, 80000, 0
        )
      `.execute(db);

      const indFin = await ag.get("/api/v1/indicadores/financeiro?periodo=mes&comparar=true");
      expect(indFin.status).toBe(200);
      expect(indFin.body).toHaveProperty("series");
      expect(indFin.body).toHaveProperty("categorias");
      expect(indFin.body).toHaveProperty("total");
      expect(indFin.body).toHaveProperty("periodo");
      expect(indFin.body.total.previsto_centavos).toBe("100000");
      expect(indFin.body.total.atrasado_centavos).toBe("20000");
      expect(indFin.body.total.inadimplencia_pb).toBe(2000);
      expect(indFin.body.total.adimplencia_pb).toBe(8000);

      // Comercial: 1 contato fora e 2 leads (1 ganho, 1 novo)
      const corr = await ag
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "Corretor Ind",
          cpf_cnpj: "11144477735",
          telefone: "(21) 99999-0903",
          papel_principal: "corretor",
          dados_corretor: { creci: "CRECI-IND-1" },
        });
      await ag.post("/api/v1/leads").set("X-CSRF-Token", csrf).send({
        tipo_registro: "contato",
        nome: "Contato Ruido",
        telefone: "(21) 98888-0001",
      });
      await ag
        .post("/api/v1/leads")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_registro: "lead",
          nome: "Lead Ind 1",
          telefone: "(21) 98888-0002",
          portal_origem_id: portalId,
          corretor_id: corr.body.id,
          imoveis: [{ imovel_id: imov1.body.id, prioridade: 1 }],
        });
      const l2 = await ag
        .post("/api/v1/leads")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_registro: "lead",
          nome: "Lead Ind 2",
          telefone: "(21) 98888-0003",
          portal_origem_id: portalId,
          corretor_id: corr.body.id,
          imoveis: [{ imovel_id: imov2.body.id, prioridade: 1 }],
        });
      let versaoL2 = l2.body.versao as number;
      for (const proxEtapa of ["contato", "visita", "proposta", "negociacao", "ganho"] as const) {
        const av = await ag
          .post(`/api/v1/leads/${l2.body.id}/etapa`)
          .set("X-CSRF-Token", csrf)
          .send({ para: proxEtapa, versao: versaoL2 });
        expect(av.status).toBe(201);
        versaoL2 = av.body.versao as number;
      }

      const indCom = await ag.get("/api/v1/indicadores/comercial?periodo=mes");
      expect(indCom.status).toBe(200);
      expect(indCom.body.total.leads_total).toBe(2);
      expect(indCom.body.total.leads_ganhos).toBe(1);
      expect(indCom.body.total.taxa_conversao_pb).toBe(5000);

      // Seed 2.000 imóveis sintéticos diretamente (com cota de proprietário em CTE) e medir <= 300ms
      await sql`
        WITH ins AS (
          INSERT INTO public.imoveis (
            codigo, tipo_imovel, logradouro, numero, bairro, cidade, estado, cep,
            pretensao, finalidade, local_chaves, locado, pendente
          )
          SELECT
            'IM' || (10000 + g)::text,
            'apartamento',
            'Rua Benchmark',
            g::text,
            'Icaraí',
            'Niterói',
            'RJ',
            '24230000',
            'locacao',
            'residencial',
            'Imobiliária',
            false,
            false
          FROM generate_series(1, 2000) AS g
          RETURNING id
        )
        INSERT INTO public.imovel_proprietarios (imovel_id, pessoa_id, cota_pb, ativo)
        SELECT id, ${prop.body.id}, 10000, true FROM ins
      `.execute(db);

      const t0 = performance.now();
      const indAdm = await ag.get("/api/v1/indicadores/administrativo?periodo=mes");
      const duracaoMs = performance.now() - t0;

      expect(indAdm.status).toBe(200);
      expect(indAdm.body.total.imoveis_total).toBe(2002);
      expect(indAdm.body.total.imoveis_locados).toBe(1);
      expect(duracaoMs).toBeLessThanOrEqual(300);

      const indInicio = await ag.get("/api/v1/indicadores/inicio?periodo=mes");
      expect(indInicio.status).toBe(200);
      expect(indInicio.body).toHaveProperty("series");
      expect(indInicio.body).toHaveProperty("total");
    } finally {
      await app.close();
    }
  });
});
