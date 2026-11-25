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
import { hashSenha } from "../../src/shared-kernel/senha.js";

function carregarEnvRaiz(): void {
  const caminhoEnv = resolve(process.cwd(), "../../.env");
  const caminhoEnvAtual = resolve(process.cwd(), ".env");
  const alvo = existsSync(caminhoEnv) ? caminhoEnv : caminhoEnvAtual;
  if (existsSync(alvo) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(alvo);
  }
}

carregarEnvRaiz();

describe("6.3 — Interações, follow-ups idempotentes e reatribuição manual", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("registra interações atualizando primeiro contato/SLA, cria follow-ups idempotentes, conclui/cancela e reatribui com gerenciar + motivo >= 3", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Interacoes",
      email: "gestor@inter.local",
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
      const agGestor = request.agent(srv);
      const loginGestor = await agGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor@inter.local", senha: "SenhaGestor!2026" });
      const csrfGestor = loginGestor.body.csrf as string;

      // Usuário comercial sem comercial.gerenciar
      const hashCom = await hashSenha("SenhaCom!2026");
      await db
        .insertInto("usuarios")
        .values({
          nome: "Comercial Comum",
          email: "comercial@inter.local",
          telefone: null,
          perfil: "administrativo",
          senha_hash: hashCom,
          ativo: true,
          trocar_senha: false,
          cor_tema: null,
          deletado_em: null,
        })
        .execute();

      const agCom = request.agent(srv);
      const loginCom = await agCom
        .post("/api/v1/auth/login")
        .send({ email: "comercial@inter.local", senha: "SenhaCom!2026" });
      const csrfCom = loginCom.body.csrf as string;

      const prop = await agGestor.post("/api/v1/pessoas").set("X-CSRF-Token", csrfGestor).send({
        tipo_pessoa: "PF",
        nome: "Prop Inter",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0030",
        papel_principal: "proprietario",
      });
      const cor1 = await agGestor.post("/api/v1/pessoas").set("X-CSRF-Token", csrfGestor).send({
        tipo_pessoa: "PF",
        nome: "Corretor Um",
        cpf_cnpj: "39053344705",
        telefone: "(21) 99999-0031",
        papel_principal: "corretor",
      });
      const cor2 = await agGestor.post("/api/v1/pessoas").set("X-CSRF-Token", csrfGestor).send({
        tipo_pessoa: "PF",
        nome: "Corretor Dois",
        cpf_cnpj: "11144477735",
        telefone: "(21) 99999-0032",
        papel_principal: "corretor",
      });
      expect(cor2.status).toBe(201);
      const imov = await agGestor
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Icaraí",
          numero: "50",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: prop.body.id, cota_pb: 10000 }],
        });
      const listas = await agGestor.get("/api/v1/listas/portais_origem");
      const portalId = listas.body.dados[0].id as number;

      const lead = await agGestor
        .post("/api/v1/leads")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_registro: "lead",
          nome: "Lead Atendimento",
          telefone: "(21) 98888-3000",
          portal_origem_id: portalId,
          corretor_id: cor1.body.id,
          imoveis: [{ imovel_id: imov.body.id, prioridade: 1, interesse: "alto" }],
        });
      const leadId = lead.body.id as number;
      expect(lead.body.status_sla).toBe("pendente");
      expect(lead.body.data_primeiro_contato).toBeNull();

      // 1. Interação atualiza primeiro contato e SLA para 'cumprido'
      const t1 = "2026-11-18T12:15:00.000Z";
      const inter1 = await agGestor
        .post(`/api/v1/leads/${leadId}/interacoes`)
        .set("X-CSRF-Token", csrfGestor)
        .send({
          canal: "telefone",
          direcao: "realizada",
          resultado: "Atendeu e pediu visita",
          realizada_em: t1,
        });
      expect(inter1.status).toBe(201);
      expect(inter1.body.lead.status_sla).toBe("cumprido");
      expect(inter1.body.lead.data_primeiro_contato).toBe(t1);

      const inter2 = await agGestor
        .post(`/api/v1/leads/${leadId}/interacoes`)
        .set("X-CSRF-Token", csrfGestor)
        .send({
          canal: "whatsapp",
          direcao: "recebida",
          resultado: "Confirmou horário",
          realizada_em: "2026-11-18T13:00:00.000Z",
        });
      expect(inter2.status).toBe(201);
      expect(inter2.body.lead.data_primeiro_contato).toBe(t1);

      // 2. Follow-ups idempotentes por (lead_id, data_agendada, tipo)
      const fup1 = await agGestor
        .post(`/api/v1/leads/${leadId}/follow-ups`)
        .set("X-CSRF-Token", csrfGestor)
        .send({ tipo: "whatsapp", data_agendada: "2026-11-20", observacao: "Mandar proposta" });
      expect(fup1.status).toBe(201);
      expect(fup1.body.duplicado).toBe(false);

      const fupRep = await agGestor
        .post(`/api/v1/leads/${leadId}/follow-ups`)
        .set("X-CSRF-Token", csrfGestor)
        .send({ tipo: "whatsapp", data_agendada: "2026-11-20", observacao: "Repetido" });
      expect(fupRep.status).toBe(200);
      expect(fupRep.body.duplicado).toBe(true);
      expect(fupRep.body.followup.id).toBe(fup1.body.followup.id);

      const fup2 = await agGestor
        .post(`/api/v1/leads/${leadId}/follow-ups`)
        .set("X-CSRF-Token", csrfGestor)
        .send({ tipo: "ligacao", data_agendada: "2026-11-21" });
      expect(fup2.status).toBe(201);

      const conc = await agGestor
        .post(`/api/v1/follow-ups/${fup1.body.followup.id}/concluir`)
        .set("X-CSRF-Token", csrfGestor);
      expect(conc.status).toBe(200);
      expect(conc.body.status).toBe("concluido");

      const cancInvalid = await agGestor
        .post(`/api/v1/follow-ups/${fup1.body.followup.id}/cancelar`)
        .set("X-CSRF-Token", csrfGestor);
      expect(cancInvalid.status).toBe(422);

      const canc = await agGestor
        .post(`/api/v1/follow-ups/${fup2.body.followup.id}/cancelar`)
        .set("X-CSRF-Token", csrfGestor);
      expect(canc.status).toBe(200);
      expect(canc.body.status).toBe("cancelado");

      // 3. Reatribuição exige gerenciar e motivo >= 3
      const reatSemPerm = await agCom
        .post(`/api/v1/leads/${leadId}/reatribuir`)
        .set("X-CSRF-Token", csrfCom)
        .send({ corretorId: cor2.body.id, motivo: "Carga equilibrada" });
      expect(reatSemPerm.status).toBe(403);

      const reatCurto = await agGestor
        .post(`/api/v1/leads/${leadId}/reatribuir`)
        .set("X-CSRF-Token", csrfGestor)
        .send({ corretorId: cor2.body.id, motivo: "ok" });
      expect(reatCurto.status).toBe(400);

      const reatOk = await agGestor
        .post(`/api/v1/leads/${leadId}/reatribuir`)
        .set("X-CSRF-Token", csrfGestor)
        .send({ corretorId: cor2.body.id, motivo: "Distribuição manual de carteira" });
      expect(reatOk.status).toBe(201);
      expect(reatOk.body.corretor_id).toBe(cor2.body.id);
      expect(reatOk.body.reatribuicoes).toHaveLength(1);
      expect(reatOk.body.reatribuicoes[0].de_corretor_id).toBe(cor1.body.id);
      expect(reatOk.body.reatribuicoes[0].para_corretor_id).toBe(cor2.body.id);
      expect(reatOk.body.reatribuicoes[0].motivo).toBe("Distribuição manual de carteira");
      expect(reatOk.body.follow_ups).toHaveLength(2);
      expect(reatOk.body.interacoes).toHaveLength(2);
    } finally {
      await app.close();
    }
  });
});
