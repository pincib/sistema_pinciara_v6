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

describe("6.5 — Contatos inválidos, correção, promoção e lead ganho -> inquilino pendente", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("lista fila de contatos inválidos, corrige sem mudar etapa/corretor/SLA, promove a lead e gera inquilino pendente ao ganhar", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Promocao",
      email: "gestor@promo.local",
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
        .send({ email: "gestor@promo.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const prop = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Prop Promocao",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0050",
        papel_principal: "proprietario",
      });
      const cor = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Corretor Promocao",
        cpf_cnpj: "39053344705",
        telefone: "(21) 99999-0051",
        papel_principal: "corretor",
      });
      const imov = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Promocao",
          numero: "88",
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

      // Lead completo não entra na fila de contatos inválidos
      const leadCompleto = await ag
        .post("/api/v1/leads")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_registro: "lead",
          nome: "Lead Completo",
          telefone: "(21) 98888-5000",
          portal_origem_id: portalId,
          corretor_id: cor.body.id,
          imoveis: [{ imovel_id: imov.body.id, prioridade: 1 }],
        });
      expect(leadCompleto.status).toBe(201);

      // Contato incompleto (sem telefone, sem email, sem portal, sem imóvel)
      const contato = await ag.post("/api/v1/leads").set("X-CSRF-Token", csrf).send({
        nome: "Contato Sem Dados",
      });
      expect(contato.status).toBe(201);
      const contatoId = contato.body.id as number;

      // 1. Fila de contatos inválidos lista só o incompleto e seus motivos
      const invalidos = await ag.get("/api/v1/comercial/contatos-invalidos");
      expect(invalidos.status).toBe(200);
      expect(invalidos.body.dados).toHaveLength(1);
      expect(invalidos.body.dados[0].id).toBe(contatoId);
      expect(invalidos.body.dados[0].motivos_invalidos).toEqual(
        expect.arrayContaining(["contato_valido", "portal", "imovel"]),
      );

      // 2. Telefone inválido no corrigir recusado sem gravar
      const corrigirRuim = await ag
        .post(`/api/v1/leads/${contatoId}/corrigir`)
        .set("X-CSRF-Token", csrf)
        .send({ telefone: "99" });
      expect(corrigirRuim.status).toBe(400);

      // Tentar promover ainda sem imóvel/portal falha
      const promoFalha = await ag
        .post(`/api/v1/leads/${contatoId}/promover`)
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(promoFalha.status).toBe(422);

      // 3. Corrigir tira da fila mantendo etapa/corretor/SLA
      const corrigirOk = await ag
        .post(`/api/v1/leads/${contatoId}/corrigir`)
        .set("X-CSRF-Token", csrf)
        .send({
          nome: "Contato Agora Valido",
          telefone: "(21) 97777-6655",
          portal_origem_id: portalId,
          imoveis: [{ imovel_id: imov.body.id, prioridade: 1, interesse: "alto" }],
        });
      expect(corrigirOk.status).toBe(200);
      expect(corrigirOk.body.tipo_registro).toBe("contato");
      expect(corrigirOk.body.etapa).toBe("novo");
      expect(corrigirOk.body.corretor_id).toBeNull();
      expect(corrigirOk.body.data_limite_sla).toBeNull();

      const invalidosDepois = await ag.get("/api/v1/comercial/contatos-invalidos");
      expect(invalidosDepois.status).toBe(200);
      expect(invalidosDepois.body.dados).toHaveLength(0);

      // 4. Promover contato -> lead (usa corretor informado ou rodízio e entra no funil)
      const promovido = await ag
        .post(`/api/v1/leads/${contatoId}/promover`)
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(promovido.status).toBe(200);
      expect(promovido.body.tipo_registro).toBe("lead");
      expect(promovido.body.corretor_id).toBe(cor.body.id);
      expect(promovido.body.data_limite_sla).toBeTruthy();

      // 5. Avançar até ganho cria pessoa inquilino pendente com imóvel de referência e portal
      let versao = promovido.body.versao as number;
      for (const etapa of ["contato", "visita", "proposta", "negociacao", "ganho"]) {
        const res = await ag
          .post(`/api/v1/leads/${contatoId}/etapa`)
          .set("X-CSRF-Token", csrf)
          .send({ para: etapa, versao });
        expect(res.status).toBe(201);
        versao = res.body.versao as number;
        if (etapa === "ganho") {
          expect(res.body.inquilino_pessoa_id).toBeTypeOf("number");
        }
      }

      const leadGanho = await ag.get(`/api/v1/leads/${contatoId}`);
      const inquilinoId = leadGanho.body.inquilino_pessoa_id as number;
      expect(inquilinoId).toBeTypeOf("number");

      const pessoaRes = await ag.get(`/api/v1/pessoas/${inquilinoId}`);
      expect(pessoaRes.status).toBe(200);
      expect(pessoaRes.body.pendente).toBe(true);
      expect(pessoaRes.body.papel_principal).toBe("inquilino");
      expect(pessoaRes.body.dados_inquilino.imovel_referencia_id).toBe(imov.body.id);
      expect(pessoaRes.body.dados_inquilino.portal_origem_id).toBe(portalId);

      // Voltar ganho -> negociacao -> ganho não duplica inquilino
      const voltaNeg = await ag
        .post(`/api/v1/leads/${contatoId}/etapa`)
        .set("X-CSRF-Token", csrf)
        .send({ para: "negociacao", versao });
      const ganhoDeNovo = await ag
        .post(`/api/v1/leads/${contatoId}/etapa`)
        .set("X-CSRF-Token", csrf)
        .send({ para: "ganho", versao: voltaNeg.body.versao });
      expect(ganhoDeNovo.body.inquilino_pessoa_id).toBe(inquilinoId);
    } finally {
      await app.close();
    }
  });
});
