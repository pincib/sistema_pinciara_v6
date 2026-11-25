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

describe("8.2 — Agenda, visibilidade, recorrência, token ICS e revogação", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("isola evento privado, exige gerenciar ao atribuir a outro, gera ICS CRLF/UTC, valida feed por token e revoga", async () => {
    const gestor = await criarPrimeiroGestor(db, {
      nome: "Gestor Agenda",
      email: "gestor@agenda.local",
      senha: "SenhaGestor!2026",
    });

    const senhaComumHash = await hashSenha("SenhaUser!2026");
    const userA = await db
      .insertInto("usuarios")
      .values({
        nome: "Usuario A",
        email: "usera@agenda.local",
        senha_hash: senhaComumHash,
        perfil: "financeiro",
        ativo: true,
        trocar_senha: false,
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    const userB = await db
      .insertInto("usuarios")
      .values({
        nome: "Usuario B",
        email: "userb@agenda.local",
        senha_hash: senhaComumHash,
        perfil: "administrativo",
        ativo: true,
        trocar_senha: false,
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    await db
      .insertInto("usuarios")
      .values({
        nome: "Usuario C",
        email: "userc@agenda.local",
        senha_hash: senhaComumHash,
        perfil: "comercial",
        ativo: true,
        trocar_senha: false,
      })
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
      const agA = request.agent(srv);
      const agB = request.agent(srv);

      const lgG = await agGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor@agenda.local", senha: "SenhaGestor!2026" });
      const csrfG = lgG.body.csrf as string;

      // Concede produtividade ler/escrever para comercial e administrativo (sem gerenciar)
      await agGestor
        .put("/api/v1/perfis/matriz")
        .set("X-CSRF-Token", csrfG)
        .send({
          itens: [
            { perfil: "financeiro", modulo: "produtividade", acao: "ler", permitido: true },
            { perfil: "financeiro", modulo: "produtividade", acao: "escrever", permitido: true },
            { perfil: "administrativo", modulo: "produtividade", acao: "ler", permitido: true },
            {
              perfil: "administrativo",
              modulo: "produtividade",
              acao: "escrever",
              permitido: true,
            },
          ],
        });

      const lgA = await agA
        .post("/api/v1/auth/login")
        .send({ email: "usera@agenda.local", senha: "SenhaUser!2026" });
      const csrfA = lgA.body.csrf as string;

      const lgB = await agB
        .post("/api/v1/auth/login")
        .send({ email: "userb@agenda.local", senha: "SenhaUser!2026" });
      const csrfB = lgB.body.csrf as string;

      // 1. A tenta atribuir evento para B sem produtividade.gerenciar -> 403
      const atribuirSemPerm = await agA
        .post("/api/v1/agenda/eventos")
        .set("X-CSRF-Token", csrfA)
        .send({
          titulo: "Reunião imposta a B",
          inicio: "2026-11-20T10:00:00.000Z",
          fim: "2026-11-20T11:00:00.000Z",
          usuario_id: userB.id,
        });
      expect(atribuirSemPerm.status).toBe(403);

      // Gestor atribui com sucesso
      const atribuirGestor = await agGestor
        .post("/api/v1/agenda/eventos")
        .set("X-CSRF-Token", csrfG)
        .send({
          titulo: "Vistoria atribuída a A",
          inicio: "2026-11-20T12:00:00.000Z",
          fim: "2026-11-20T13:00:00.000Z",
          usuario_id: userA.id,
        });
      expect(atribuirGestor.status).toBe(201);
      expect(gestor.id).toBeTypeOf("number");

      // 2. B cria evento privado e A cria evento recorrente semanal (3 ocorrências)
      const privB = await agB.post("/api/v1/agenda/eventos").set("X-CSRF-Token", csrfB).send({
        titulo: "Segredo Exclusivo de B",
        inicio: "2026-11-21T10:00:00.000Z",
        fim: "2026-11-21T11:00:00.000Z",
        visibilidade: "privado",
      });
      expect(privB.status).toBe(201);

      const recA = await agA.post("/api/v1/agenda/eventos").set("X-CSRF-Token", csrfA).send({
        titulo: "Follow-up semanal de A",
        inicio: "2026-11-21T14:00:00.000Z",
        fim: "2026-11-21T15:00:00.000Z",
        visibilidade: "privado",
        regra_recorrencia: "semanal",
        ocorrencias: 3,
      });
      expect(recA.status).toBe(201);
      expect(recA.body.ocorrencias).toHaveLength(3);

      // 3. Editar esta_e_seguintes a partir da 2ª ocorrência preserva a 1ª e altera 2ª e 3ª
      const segundaOcorrenciaId = recA.body.ocorrencias[1].id as number;
      const patchRec = await agA
        .patch(`/api/v1/agenda/eventos/${segundaOcorrenciaId}`)
        .set("X-CSRF-Token", csrfA)
        .send({ titulo: "Follow-up ajustado", escopo: "esta_e_seguintes" });
      expect(patchRec.status).toBe(200);

      const listaA = await agA.get(
        "/api/v1/agenda/eventos?inicio=2026-11-19T00:00:00.000Z&fim=2026-12-30T23:59:59.000Z",
      );
      expect(listaA.status).toBe(200);
      const titulosA = (listaA.body.dados as Array<{ titulo: string }>).map((e) => e.titulo);
      expect(titulosA).toContain("Follow-up semanal de A");
      expect(titulosA).toContain("Follow-up ajustado");
      expect(titulosA).not.toContain("Segredo Exclusivo de B");

      // Regra de dono: comercial (acesso igual ao gestor) também não lê o privado de B
      const agC = request.agent(srv);
      await agC
        .post("/api/v1/auth/login")
        .send({ email: "userc@agenda.local", senha: "SenhaUser!2026" });
      const listaC = await agC.get(
        "/api/v1/agenda/eventos?inicio=2026-11-19T00:00:00.000Z&fim=2026-12-30T23:59:59.000Z",
      );
      expect(listaC.status).toBe(200);
      expect((listaC.body.dados as Array<{ titulo: string }>).map((e) => e.titulo)).not.toContain(
        "Segredo Exclusivo de B",
      );

      // 4. Token de agenda de A: gerado uma vez, guardado como hash, feed público sem sessão funciona, privado de B fora, revogação invalida antigo
      const tokRes = await agA
        .post("/api/v1/agenda/token/revogar")
        .set("X-CSRF-Token", csrfA)
        .send({});
      expect(tokRes.status).toBe(200);
      const tokenA = tokRes.body.token as string;
      expect(tokenA.length).toBeGreaterThanOrEqual(32);

      const linhaHash = await db
        .selectFrom("agenda_tokens")
        .select("token_hash")
        .where("usuario_id", "=", userA.id)
        .executeTakeFirstOrThrow();
      expect(linhaHash.token_hash).toHaveLength(64);
      expect(linhaHash.token_hash).not.toBe(tokenA);

      // Requisição SEM sessão ao feed ICS público de A
      const feedA = await request(srv).get(`/api/v1/agenda/feed/${tokenA}.ics`);
      expect(feedA.status).toBe(200);
      expect(feedA.text).toContain("BEGIN:VCALENDAR\r\n");
      expect(feedA.text).toContain("DTSTART:20261120T120000Z\r\n");
      expect(feedA.text).toContain("Follow-up ajustado");
      expect(feedA.text).not.toContain("Segredo Exclusivo de B");

      // GET /agenda/ics autenticado com CRLF e UTC
      const icsAuth = await agA.get(
        "/api/v1/agenda/ics?inicio=2026-11-19T00:00:00.000Z&fim=2026-12-30T23:59:59.000Z",
      );
      expect(icsAuth.status).toBe(200);
      expect(icsAuth.text).toContain("\r\n");
      expect(icsAuth.text).toContain("Z\r\n");

      // Revogar gera novo token e bloqueia o antigo
      const tokRes2 = await agA
        .post("/api/v1/agenda/token/revogar")
        .set("X-CSRF-Token", csrfA)
        .send({});
      expect(tokRes2.status).toBe(200);
      expect(tokRes2.body.token).not.toBe(tokenA);

      const feedAntigo = await request(srv).get(`/api/v1/agenda/feed/${tokenA}.ics`);
      expect([401, 404]).toContain(feedAntigo.status);

      const feedNovo = await request(srv).get(`/api/v1/agenda/feed/${tokRes2.body.token}.ics`);
      expect(feedNovo.status).toBe(200);
    } finally {
      await app.close();
    }
  });
});
