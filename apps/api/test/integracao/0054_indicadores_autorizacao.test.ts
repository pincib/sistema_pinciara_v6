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
import { RELOGIO_TOKEN } from "../../src/shared-kernel/relogio.js";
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

describe("8.6 — Autorização dos indicadores por perfil e filtro comercial no Início", () => {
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

  it("restringe dashboards ao gestor (403 para demais perfis) e filtra Início por perfil e carteira comercial", async () => {
    const agoraFixo = new Date("2026-11-20T14:00:00.000Z");

    await criarPrimeiroGestor(db, {
      nome: "Gestor Auth Ind",
      email: "gestor@authind.local",
      senha: "SenhaGestor!2026",
    });

    const senhaComumHash = await hashSenha("SenhaPerfil!2026");
    const [usrFin, usrAdm, usrComA, usrComB] = await db
      .insertInto("usuarios")
      .values([
        {
          nome: "Usuario Financeiro",
          email: "fin@authind.local",
          telefone: null,
          perfil: "financeiro",
          senha_hash: senhaComumHash,
          ativo: true,
          trocar_senha: false,
          cor_tema: null,
          deletado_em: null,
        },
        {
          nome: "Usuario Administrativo",
          email: "adm@authind.local",
          telefone: null,
          perfil: "administrativo",
          senha_hash: senhaComumHash,
          ativo: true,
          trocar_senha: false,
          cor_tema: null,
          deletado_em: null,
        },
        {
          nome: "Corretor A",
          email: "comerciala@authind.local",
          telefone: null,
          perfil: "comercial",
          senha_hash: senhaComumHash,
          ativo: true,
          trocar_senha: false,
          cor_tema: null,
          deletado_em: null,
        },
        {
          nome: "Corretor B",
          email: "comercialb@authind.local",
          telefone: null,
          perfil: "comercial",
          senha_hash: senhaComumHash,
          ativo: true,
          trocar_senha: false,
          cor_tema: null,
          deletado_em: null,
        },
      ])
      .returning("id")
      .execute();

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
      const agGestor = request.agent(srv);
      const agFin = request.agent(srv);
      const agAdm = request.agent(srv);
      const agComA = request.agent(srv);
      const agComB = request.agent(srv);

      const lgGestor = await agGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor@authind.local", senha: "SenhaGestor!2026" });
      const csrfGestor = lgGestor.body.csrf as string;

      await agFin
        .post("/api/v1/auth/login")
        .send({ email: "fin@authind.local", senha: "SenhaPerfil!2026" });
      await agAdm
        .post("/api/v1/auth/login")
        .send({ email: "adm@authind.local", senha: "SenhaPerfil!2026" });
      const lgComA = await agComA
        .post("/api/v1/auth/login")
        .send({ email: "comerciala@authind.local", senha: "SenhaPerfil!2026" });
      const csrfComA = lgComA.body.csrf as string;
      await agComB
        .post("/api/v1/auth/login")
        .send({ email: "comercialb@authind.local", senha: "SenhaPerfil!2026" });

      // Concede permissões operacionais básicas aos perfis não-gestor (sem indicadores)
      await agGestor
        .put("/api/v1/perfis/matriz")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          itens: [
            { perfil: "comercial", modulo: "comercial", acao: "ler", permitido: true },
            { perfil: "comercial", modulo: "comercial", acao: "escrever", permitido: true },
            { perfil: "comercial", modulo: "produtividade", acao: "ler", permitido: true },
            { perfil: "comercial", modulo: "produtividade", acao: "escrever", permitido: true },
            { perfil: "financeiro", modulo: "indicadores", acao: "ler", permitido: true },
            { perfil: "administrativo", modulo: "indicadores", acao: "ler", permitido: true },
            { perfil: "comercial", modulo: "indicadores", acao: "ler", permitido: true },
          ],
        });

      // Semeia proprietário, imóvel, 2 corretores, 2 leads + follow-ups e eventos de agenda hoje
      const prop = await agGestor.post("/api/v1/pessoas").set("X-CSRF-Token", csrfGestor).send({
        tipo_pessoa: "PF",
        nome: "Prop AuthInd",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0800",
        papel_principal: "proprietario",
      });
      const corA = await agGestor
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_pessoa: "PF",
          nome: "Corretor A Pessoa",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0801",
          papel_principal: "corretor",
          dados_corretor: { usuario_id: usrComA?.id },
        });
      const corB = await agGestor
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_pessoa: "PF",
          nome: "Corretor B Pessoa",
          cpf_cnpj: "11144477735",
          telefone: "(21) 99999-0802",
          papel_principal: "corretor",
          dados_corretor: { usuario_id: usrComB?.id },
        });
      const imov = await agGestor
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua AuthInd",
          numero: "100",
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

      const leadA = await agGestor
        .post("/api/v1/leads")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_registro: "lead",
          nome: "Lead Exclusivo A",
          telefone: "(21) 98888-0801",
          portal_origem_id: portalId,
          corretor_id: corA.body.id,
          imoveis: [{ imovel_id: imov.body.id, prioridade: 1 }],
        });
      const leadB = await agGestor
        .post("/api/v1/leads")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_registro: "lead",
          nome: "Lead Exclusivo B",
          telefone: "(21) 98888-0802",
          portal_origem_id: portalId,
          corretor_id: corB.body.id,
          imoveis: [{ imovel_id: imov.body.id, prioridade: 1 }],
        });
      expect(leadA.status).toBe(201);
      expect(leadB.status).toBe(201);

      const fupA = await agComA
        .post(`/api/v1/leads/${leadA.body.id}/follow-ups`)
        .set("X-CSRF-Token", csrfComA)
        .send({ tipo: "whatsapp", data_agendada: "2026-11-25" });
      expect(fupA.status).toBe(201);

      // Cria follow-up para Lead do Corretor B pelo Gestor
      const fupB = await agGestor
        .post(`/api/v1/leads/${leadB.body.id}/follow-ups`)
        .set("X-CSRF-Token", csrfGestor)
        .send({ tipo: "ligacao", data_agendada: "2026-11-26" });
      expect(fupB.status).toBe(201);

      // Cria evento de agenda hoje para Corretor A e para Corretor B
      await db
        .insertInto("agenda_eventos")
        .values([
          {
            usuario_id: usrComA?.id ?? 0,
            criado_por: usrComA?.id ?? 0,
            titulo: "Visita do Corretor A",
            descricao: null,
            inicio: new Date("2026-11-20T15:00:00.000Z"),
            fim: new Date("2026-11-20T16:00:00.000Z"),
            dia_inteiro: false,
            visibilidade: "privado",
            visivel_perfis: [],
            imovel_id: imov.body.id,
            lead_id: leadA.body.id,
            origem: "visita",
          },
          {
            usuario_id: usrComB?.id ?? 0,
            criado_por: usrComB?.id ?? 0,
            titulo: "Visita do Corretor B",
            descricao: null,
            inicio: new Date("2026-11-20T17:00:00.000Z"),
            fim: new Date("2026-11-20T18:00:00.000Z"),
            dia_inteiro: false,
            visibilidade: "privado",
            visivel_perfis: [],
            imovel_id: imov.body.id,
            lead_id: leadB.body.id,
            origem: "visita",
          },
        ])
        .execute();

      // 1. Matriz perfil x endpoint:
      // Gestor -> 200 em todos os 4
      for (const rota of [
        "/api/v1/indicadores/inicio",
        "/api/v1/indicadores/financeiro",
        "/api/v1/indicadores/comercial",
        "/api/v1/indicadores/administrativo",
      ]) {
        const res = await agGestor.get(rota);
        expect(res.status, `Gestor em ${rota}`).toBe(200);
      }

      // Não-gestores -> 403 nos 3 dashboards completos, mesmo com indicadores.ler na matriz
      for (const [nome, agente] of [
        ["financeiro", agFin],
        ["administrativo", agAdm],
        ["comercial", agComA],
      ] as const) {
        for (const rotaRestrita of [
          "/api/v1/indicadores/financeiro",
          "/api/v1/indicadores/comercial",
          "/api/v1/indicadores/administrativo",
        ]) {
          const res = await agente.get(rotaRestrita);
          expect(res.status, `${nome} em ${rotaRestrita}`).toBe(403);
          expect(res.body.erro.codigo).toBe("SEM_PERMISSAO");
        }
      }

      // 2. /indicadores/inicio por perfil
      const inicioGestor = await agGestor.get("/api/v1/indicadores/inicio");
      expect(inicioGestor.status).toBe(200);
      expect(inicioGestor.body.perfil).toBe("gestor");
      expect(inicioGestor.body.total.comercial.leads_total).toBe(2);
      expect(Array.isArray(inicioGestor.body.atividade_recente)).toBe(true);

      const inicioFin = await agFin.get("/api/v1/indicadores/inicio");
      expect(inicioFin.status).toBe(200);
      expect(inicioFin.body.perfil).toBe("financeiro");
      expect(inicioFin.body.total.previsto_centavos).toBeDefined();
      expect(inicioFin.body.meus_followups).toBeUndefined();

      const inicioAdm = await agAdm.get("/api/v1/indicadores/inicio");
      expect(inicioAdm.status).toBe(200);
      expect(inicioAdm.body.perfil).toBe("administrativo");
      expect(inicioAdm.body.total.imoveis_total).toBe(1);
      expect(inicioAdm.body.meus_followups).toBeUndefined();

      // 3. Comercial sem comercial.gerenciar -> vê APENAS próprios leads, follow-ups e agenda hoje
      const inicioComA = await agComA.get("/api/v1/indicadores/inicio");
      expect(inicioComA.status).toBe(200);
      expect(inicioComA.body.perfil).toBe("comercial");
      expect(inicioComA.body.total.leads_total).toBe(1);
      expect(inicioComA.body.total.followups_pendentes).toBe(1);
      expect(inicioComA.body.meus_followups).toHaveLength(1);
      expect(inicioComA.body.meus_followups[0].lead_nome).toBe("Lead Exclusivo A");
      expect(inicioComA.body.agenda_hoje).toHaveLength(1);
      expect(inicioComA.body.agenda_hoje[0].titulo).toBe("Visita do Corretor A");

      const inicioComB = await agComB.get("/api/v1/indicadores/inicio");
      expect(inicioComB.status).toBe(200);
      expect(inicioComB.body.total.leads_total).toBe(1);
      expect(inicioComB.body.meus_followups).toHaveLength(1);
      expect(inicioComB.body.meus_followups[0].lead_nome).toBe("Lead Exclusivo B");
      expect(inicioComB.body.agenda_hoje).toHaveLength(1);
      expect(inicioComB.body.agenda_hoje[0].titulo).toBe("Visita do Corretor B");

      // 4. Comercial COM comercial.gerenciar na matriz (§11.13.1) -> vê todos os leads e follow-ups
      await agGestor
        .put("/api/v1/perfis/matriz")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          itens: [{ perfil: "comercial", modulo: "comercial", acao: "gerenciar", permitido: true }],
        });

      const inicioComAGerente = await agComA.get("/api/v1/indicadores/inicio");
      expect(inicioComAGerente.status).toBe(200);
      expect(inicioComAGerente.body.total.leads_total).toBe(2);
      expect(inicioComAGerente.body.total.followups_pendentes).toBe(2);
      expect(inicioComAGerente.body.meus_followups).toHaveLength(2);
      expect(inicioComAGerente.body.agenda_hoje).toHaveLength(1);

      expect(usrFin?.id).toBeGreaterThan(0);
      expect(usrAdm?.id).toBeGreaterThan(0);
    } finally {
      await app.close();
    }
  });
});
