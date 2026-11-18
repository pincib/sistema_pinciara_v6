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

describe("6.1 — Leads, contatos, deferred trigger de imóvel e métricas do funil", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("cria lead com código LE, prioridade 1 como imóvel principal, contato fora das métricas, valida trigger DEFERRABLE no COMMIT e suporta PATCH/DELETE/busca/exportação", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Comercial",
      email: "gestor@leads.local",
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
        .send({ email: "gestor@leads.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const propRes = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Proprietario Lead",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0010",
        papel_principal: "proprietario",
      });
      const propId = propRes.body.id as number;

      const corrRes = await ag
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "Corretor Alfa",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0011",
          papel_principal: "corretor",
          dados_corretor: { creci: "RJ-12345" },
        });
      const corretorId = corrRes.body.id as number;

      const imovel1Res = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Icaraí Lead",
          numero: "100",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: propId, cota_pb: 10000 }],
        });
      const imovel1Id = imovel1Res.body.id as number;

      const imovel2Res = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "casa",
          logradouro: "Rua Ingá Lead",
          numero: "200",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24210000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: propId, cota_pb: 10000 }],
        });
      const imovel2Id = imovel2Res.body.id as number;

      const listas = await ag.get("/api/v1/listas/portais_origem");
      const portalId = listas.body.dados[0].id as number;

      // 1. Telefone inválido recusado sem gravar
      const telInvalido = await ag.post("/api/v1/leads").set("X-CSRF-Token", csrf).send({
        nome: "Lead Invalido",
        telefone: "123",
      });
      expect(telInvalido.status).toBe(400);

      // 2. Forçar tipo_registro='lead' sem imóvel é recusado
      const leadSemImovel = await ag.post("/api/v1/leads").set("X-CSRF-Token", csrf).send({
        tipo_registro: "lead",
        nome: "Lead Sem Imovel",
        telefone: "(21) 98888-7766",
        portal_origem_id: portalId,
        corretor_id: corretorId,
        imoveis: [],
      });
      expect(leadSemImovel.status).toBe(422);

      // 3. Contato sem imóvel (sem tipo_registro explícito ou como 'contato') é aceito
      const contatoRes = await ag.post("/api/v1/leads").set("X-CSRF-Token", csrf).send({
        nome: "Contato Parcial",
        telefone: "(21) 98888-1122",
      });
      expect(contatoRes.status).toBe(201);
      expect(contatoRes.body.codigo).toMatch(/^LE\d+$/);
      expect(contatoRes.body.tipo_registro).toBe("contato");
      expect(contatoRes.body.telefone).toBe("5521988881122");
      expect(contatoRes.body.imoveis).toEqual([]);

      // 4. Lead completo com 2 imóveis (prioridade 2 e prioridade 1 -> principal é prioridade 1)
      const leadRes = await ag
        .post("/api/v1/leads")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_registro: "lead",
          nome: "Maria Interessada",
          telefone: "(21) 97777-3344",
          email: "maria@lead.local",
          portal_origem_id: portalId,
          corretor_id: corretorId,
          orcamento_centavos: "350000",
          preferencias: "2 quartos com varanda",
          imoveis: [
            { imovel_id: imovel2Id, prioridade: 2, interesse: "medio" },
            { imovel_id: imovel1Id, prioridade: 1, interesse: "alto" },
          ],
        });
      expect(leadRes.status).toBe(201);
      expect(leadRes.body.codigo).toMatch(/^LE\d+$/);
      expect(leadRes.body.tipo_registro).toBe("lead");
      expect(leadRes.body.etapa).toBe("novo");
      expect(leadRes.body.status_sla).toBe("pendente");
      expect(leadRes.body.imovel_principal_id).toBe(imovel1Id);
      expect(leadRes.body.imoveis.map((i: { imovel_id: number }) => i.imovel_id)).toEqual([
        imovel1Id,
        imovel2Id,
      ]);

      const leadId = leadRes.body.id as number;

      // 5. Listagem: métricas ignoram o contato e contabilizam apenas leads completos
      const listRes = await ag.get("/api/v1/leads");
      expect(listRes.status).toBe(200);
      expect(listRes.body.total).toBe(2);
      expect(listRes.body.metricas.total_leads).toBe(1);
      expect(listRes.body.metricas.por_etapa.novo).toBe(1);

      const apenasLeads = await ag.get("/api/v1/leads?tipo_registro=lead");
      expect(apenasLeads.status).toBe(200);
      expect(apenasLeads.body.dados).toHaveLength(1);
      expect(apenasLeads.body.dados[0].id).toBe(leadId);

      // 6. Trigger DEFERRABLE no banco: INSERT sem lead_imoveis falha somente no COMMIT
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query(
          `INSERT INTO public.leads (codigo, tipo_registro, nome, portal_origem_id, corretor_id)
           VALUES ('LE9999', 'lead', 'Direto SQL', $1, $2)`,
          [portalId, corretorId],
        );
        await expect(client.query("COMMIT")).rejects.toThrow(/LEAD_INCOMPLETO/);
        await client.query("ROLLBACK");

        await client.query("BEGIN");
        const insLead = await client.query(
          `INSERT INTO public.leads (codigo, tipo_registro, nome, portal_origem_id, corretor_id)
           VALUES ('LE9998', 'lead', 'Direto SQL Valido', $1, $2) RETURNING id`,
          [portalId, corretorId],
        );
        await client.query(
          `INSERT INTO public.lead_imoveis (lead_id, imovel_id, prioridade, interesse)
           VALUES ($1, $2, 1, 'alto')`,
          [insLead.rows[0].id, imovel1Id],
        );
        await expect(client.query("COMMIT")).resolves.toBeDefined();
      } finally {
        client.release();
      }

      // 7. Ficha individual + PATCH com controle de versão (409 em versão antiga)
      const getRes = await ag.get(`/api/v1/leads/${leadId}`);
      expect(getRes.status).toBe(200);
      expect(getRes.body.imovel_principal_id).toBe(imovel1Id);

      const patchOk = await ag.patch(`/api/v1/leads/${leadId}`).set("X-CSRF-Token", csrf).send({
        versao: getRes.body.versao,
        nome: "Maria Clara Interessada",
        orcamento_centavos: "400000",
      });
      expect(patchOk.status).toBe(200);
      expect(patchOk.body.versao).toBe(getRes.body.versao + 1);

      const patchStale = await ag.patch(`/api/v1/leads/${leadId}`).set("X-CSRF-Token", csrf).send({
        versao: getRes.body.versao,
        nome: "Versão Velha",
      });
      expect(patchStale.status).toBe(409);

      // 8. Busca global e exportação
      const busca = await ag.get(`/api/v1/busca?q=${encodeURIComponent(leadRes.body.codigo)}`);
      expect(busca.status).toBe(200);
      expect(busca.body.dados.some((r: { entidade: string }) => r.entidade === "lead")).toBe(true);

      const exp = await ag.get("/api/v1/exportacoes/leads?formato=csv");
      expect(exp.status).toBe(200);
      expect(exp.text).toContain(leadRes.body.codigo);

      // 9. Soft-delete (lixeira) e restauração
      const del = await ag.delete(`/api/v1/leads/${leadId}`).set("X-CSRF-Token", csrf);
      expect(del.status).toBe(204);

      const sumido = await ag.get(`/api/v1/leads/${leadId}`);
      expect(sumido.status).toBe(404);

      const rest = await ag
        .post(`/api/v1/lixeira/lead/${leadId}/restaurar`)
        .set("X-CSRF-Token", csrf);
      expect(rest.status).toBe(200);

      const deVolta = await ag.get(`/api/v1/leads/${leadId}`);
      expect(deVolta.status).toBe(200);
    } finally {
      await app.close();
    }
  });
});
