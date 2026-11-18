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

describe("6.2 — Funil de leads, matriz de transições e histórico append-only", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("respeita matriz de transições, perder/reativar, ganho<->negociacao, rejeita salto e mantém lead_historico_etapas append-only", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Funil",
      email: "gestor@funil.local",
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
        .send({ email: "gestor@funil.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const prop = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Prop Funil",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0020",
        papel_principal: "proprietario",
      });
      const cor = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Corretor Funil",
        cpf_cnpj: "39053344705",
        telefone: "(21) 99999-0021",
        papel_principal: "corretor",
      });
      const imov = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Funil",
          numero: "123",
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

      const lead = await ag
        .post("/api/v1/leads")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_registro: "lead",
          nome: "Lead Jornada",
          telefone: "(21) 98888-2000",
          portal_origem_id: portalId,
          corretor_id: cor.body.id,
          imoveis: [{ imovel_id: imov.body.id, prioridade: 1, interesse: "alto" }],
        });
      const leadId = lead.body.id as number;
      let versao = lead.body.versao as number;

      // Salto inválido: novo -> ganho
      const salto = await ag
        .post(`/api/v1/leads/${leadId}/etapa`)
        .set("X-CSRF-Token", csrf)
        .send({ para: "ganho", versao });
      expect(salto.status).toBe(422);

      // Fluxo sequencial novo -> contato -> visita -> proposta -> negociacao -> ganho -> negociacao
      for (const etapa of ["contato", "visita", "proposta", "negociacao", "ganho", "negociacao"]) {
        const res = await ag
          .post(`/api/v1/leads/${leadId}/etapa`)
          .set("X-CSRF-Token", csrf)
          .send({ para: etapa, versao });
        expect(res.status).toBe(201);
        expect(res.body.etapa).toBe(etapa);
        versao = res.body.versao as number;
      }

      // Perder exige detalhe >= 3 e motivo válido
      const perderInvalido = await ag
        .post(`/api/v1/leads/${leadId}/perder`)
        .set("X-CSRF-Token", csrf)
        .send({ motivo: "preco", detalhe: "ab", versao });
      expect(perderInvalido.status).toBe(400);

      const perdeu = await ag
        .post(`/api/v1/leads/${leadId}/perder`)
        .set("X-CSRF-Token", csrf)
        .send({ motivo: "preco", detalhe: "Achou aluguel alto", versao });
      expect(perdeu.status).toBe(201);
      expect(perdeu.body.etapa).toBe("perdido");
      expect(perdeu.body.motivo_perda).toBe("preco");
      versao = perdeu.body.versao as number;

      // Reativar proibido para proposta
      const reatProposta = await ag
        .post(`/api/v1/leads/${leadId}/reativar`)
        .set("X-CSRF-Token", csrf)
        .send({ para: "proposta", versao });
      expect(reatProposta.status).toBe(400);

      // Reativar para visita permitido e limpa motivo_perda
      const reativado = await ag
        .post(`/api/v1/leads/${leadId}/reativar`)
        .set("X-CSRF-Token", csrf)
        .send({ para: "visita", versao });
      expect(reativado.status).toBe(201);
      expect(reativado.body.etapa).toBe("visita");
      expect(reativado.body.motivo_perda).toBeNull();

      // Histórico na ficha contém as transições
      const ficha = await ag.get(`/api/v1/leads/${leadId}`);
      expect(ficha.status).toBe(200);
      expect(ficha.body.historico_etapas.length).toBeGreaterThanOrEqual(8);

      // Append-only no banco: UPDATE / DELETE em lead_historico_etapas falha
      await expect(
        sql`DELETE FROM public.lead_historico_etapas WHERE lead_id = ${leadId}`.execute(db),
      ).rejects.toThrow(/REGISTRO_IMUTAVEL_APPEND_ONLY/);
      await expect(
        sql`UPDATE public.lead_historico_etapas SET para_etapa = 'novo' WHERE lead_id = ${leadId}`.execute(
          db,
        ),
      ).rejects.toThrow(/REGISTRO_IMUTAVEL_APPEND_ONLY/);
    } finally {
      await app.close();
    }
  });
});
