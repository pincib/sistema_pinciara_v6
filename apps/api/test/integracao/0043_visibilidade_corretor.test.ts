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

describe("6.7 — Visibilidade do corretor e proteção contra IDOR (LeadPolicy)", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("permite leitura por todos com comercial.ler, bloqueia escrita de corretor A no lead do corretor B (403) e permite dono ou gestor", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Policy",
      email: "gestor@policy.local",
      senha: "SenhaGestor!2026",
    });

    const hashA = await hashSenha("SenhaCorA!2026");
    const hashB = await hashSenha("SenhaCorB!2026");
    const [usrA, usrB] = await db
      .insertInto("usuarios")
      .values([
        {
          nome: "Corretor A User",
          email: "corretora@policy.local",
          telefone: null,
          perfil: "administrativo",
          senha_hash: hashA,
          ativo: true,
          trocar_senha: false,
          cor_tema: null,
          deletado_em: null,
        },
        {
          nome: "Corretor B User",
          email: "corretorb@policy.local",
          telefone: null,
          perfil: "administrativo",
          senha_hash: hashB,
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
      .compile();

    const app = modulo.createNestApplication();
    configurarAplicacaoNest(app);
    await app.init();

    try {
      const srv = app.getHttpServer();
      const agGestor = request.agent(srv);
      const loginGestor = await agGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor@policy.local", senha: "SenhaGestor!2026" });
      const csrfGestor = loginGestor.body.csrf as string;

      // Concede comercial.ler e comercial.escrever ao perfil comercial
      const grantRes = await agGestor
        .put("/api/v1/perfis/matriz")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          itens: [
            { perfil: "administrativo", modulo: "comercial", acao: "ler", permitido: true },
            { perfil: "administrativo", modulo: "comercial", acao: "escrever", permitido: true },
          ],
        });
      expect(grantRes.status).toBe(200);

      const agA = request.agent(srv);
      const loginA = await agA
        .post("/api/v1/auth/login")
        .send({ email: "corretora@policy.local", senha: "SenhaCorA!2026" });
      const csrfA = loginA.body.csrf as string;

      const agB = request.agent(srv);
      const loginB = await agB
        .post("/api/v1/auth/login")
        .send({ email: "corretorb@policy.local", senha: "SenhaCorB!2026" });
      const csrfB = loginB.body.csrf as string;

      const prop = await agGestor.post("/api/v1/pessoas").set("X-CSRF-Token", csrfGestor).send({
        tipo_pessoa: "PF",
        nome: "Prop Policy",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0070",
        papel_principal: "proprietario",
      });

      const corA = await agGestor
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_pessoa: "PF",
          nome: "Corretor A Pessoa",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0071",
          papel_principal: "corretor",
          dados_corretor: { usuario_id: usrA?.id },
        });
      expect(corA.status).toBe(201);

      const corB = await agGestor
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_pessoa: "PF",
          nome: "Corretor B Pessoa",
          cpf_cnpj: "11144477735",
          telefone: "(21) 99999-0072",
          papel_principal: "corretor",
          dados_corretor: { usuario_id: usrB?.id },
        });
      expect(corB.status).toBe(201);

      const imov = await agGestor
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Policy",
          numero: "403",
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

      // Lead pertence ao Corretor B
      const leadBRes = await agGestor
        .post("/api/v1/leads")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_registro: "lead",
          nome: "Lead do B",
          telefone: "(21) 98888-7000",
          portal_origem_id: portalId,
          corretor_id: corB.body.id,
          imoveis: [{ imovel_id: imov.body.id, prioridade: 1 }],
        });
      const leadBId = leadBRes.body.id as number;
      const versaoB = leadBRes.body.versao as number;

      // Corretor B cria um follow-up próprio
      const fupBRes = await agB
        .post(`/api/v1/leads/${leadBId}/follow-ups`)
        .set("X-CSRF-Token", csrfB)
        .send({ tipo: "whatsapp", data_agendada: "2026-11-25" });
      expect(fupBRes.status).toBe(201);
      const fupBId = fupBRes.body.followup.id as number;

      // 1. Corretor A LÊ o lead de B normalmente (listagem, ficha, whatsapp link)
      const listA = await agA.get("/api/v1/leads");
      expect(listA.status).toBe(200);
      expect(listA.body.dados.some((l: { id: number }) => l.id === leadBId)).toBe(true);

      const readBByA = await agA.get(`/api/v1/leads/${leadBId}`);
      expect(readBByA.status).toBe(200);
      expect(readBByA.body.id).toBe(leadBId);

      const waBByA = await agA.get(`/api/v1/leads/${leadBId}/whatsapp`);
      expect(waBByA.status).toBe(200);

      // 2. IDOR: Corretor A NÃO escreve em nenhuma ação sobre o lead de B (403)
      const tentativasIdor = [
        await agA
          .patch(`/api/v1/leads/${leadBId}`)
          .set("X-CSRF-Token", csrfA)
          .send({ versao: versaoB, nome: "Sequestrado" }),
        await agA
          .post(`/api/v1/leads/${leadBId}/corrigir`)
          .set("X-CSRF-Token", csrfA)
          .send({ nome: "Sequestrado" }),
        await agA
          .post(`/api/v1/leads/${leadBId}/etapa`)
          .set("X-CSRF-Token", csrfA)
          .send({ para: "contato", versao: versaoB }),
        await agA
          .post(`/api/v1/leads/${leadBId}/perder`)
          .set("X-CSRF-Token", csrfA)
          .send({ motivo: "desistiu", detalhe: "Tentativa indevida" }),
        await agA
          .post(`/api/v1/leads/${leadBId}/interacoes`)
          .set("X-CSRF-Token", csrfA)
          .send({ canal: "telefone", direcao: "realizada", resultado: "IDOR" }),
        await agA
          .post(`/api/v1/leads/${leadBId}/follow-ups`)
          .set("X-CSRF-Token", csrfA)
          .send({ tipo: "ligacao", data_agendada: "2026-11-26" }),
        await agA.post(`/api/v1/follow-ups/${fupBId}/concluir`).set("X-CSRF-Token", csrfA),
        await agA.post(`/api/v1/follow-ups/${fupBId}/cancelar`).set("X-CSRF-Token", csrfA),
        await agA
          .post(`/api/v1/leads/${leadBId}/whatsapp/registro`)
          .set("X-CSRF-Token", csrfA)
          .send({}),
      ];

      for (const tent of tentativasIdor) {
        expect(tent.status).toBe(403);
      }

      // 3. Corretor B escreve no próprio lead
      const okB = await agB
        .post(`/api/v1/leads/${leadBId}/interacoes`)
        .set("X-CSRF-Token", csrfB)
        .send({ canal: "whatsapp", direcao: "realizada", resultado: "Corretor B atendeu" });
      expect(okB.status).toBe(201);

      const okConcB = await agB
        .post(`/api/v1/follow-ups/${fupBId}/concluir`)
        .set("X-CSRF-Token", csrfB);
      expect(okConcB.status).toBe(200);

      // 4. Gestor escreve em qualquer lead
      const okGestor = await agGestor
        .post(`/api/v1/leads/${leadBId}/etapa`)
        .set("X-CSRF-Token", csrfGestor)
        .send({ para: "contato", versao: okB.body.lead.versao });
      expect(okGestor.status).toBe(201);
      expect(okGestor.body.etapa).toBe("contato");
    } finally {
      await app.close();
    }
  });
});
