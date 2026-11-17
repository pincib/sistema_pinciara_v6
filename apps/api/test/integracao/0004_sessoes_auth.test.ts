import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { criarPrimeiroGestor } from "../../src/nucleo/usuarios/criar-gestor.js";
import { criarBanco, fecharPool, obterUrlBancoTeste } from "../../src/shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../src/shared-kernel/banco.module.js";
import { RELOGIO_TOKEN, type Relogio } from "../../src/shared-kernel/relogio.js";

function carregarEnvRaiz(): void {
  const caminhoEnv = resolve(process.cwd(), "../../.env");
  const caminhoEnvAtual = resolve(process.cwd(), ".env");
  const alvo = existsSync(caminhoEnv) ? caminhoEnv : caminhoEnvAtual;
  if (existsSync(alvo) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(alvo);
  }
}

carregarEnvRaiz();

describe("0004_sessoes — login, logout, sessão, expiração 12h e CSRF", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  let agoraAtual = new Date("2026-11-17T12:00:00.000Z");
  const relogioTeste: Relogio = {
    agora: () => new Date(agoraAtual.getTime()),
  };

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  beforeEach(async () => {
    agoraAtual = new Date("2026-11-17T12:00:00.000Z");
    await sql`TRUNCATE TABLE public.sessoes, public.usuarios RESTART IDENTITY CASCADE`.execute(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("executa login sem CSRF, exige CSRF em mutação, expira em 12h, revoga outras sessões ao trocar senha e revoga no logout", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Auth",
      email: "gestor@auth.local",
      senha: "SenhaGestor!2026",
    });

    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(BANCO_KYSELY)
      .useValue(db)
      .overrideProvider(RELOGIO_TOKEN)
      .useValue(relogioTeste)
      .compile();

    const app = modulo.createNestApplication();
    configurarAplicacaoNest(app);
    await app.init();

    try {
      const srv = app.getHttpServer();

      // Erro de login é genérico para e-mail inexistente ou senha errada
      const resEmailInexistente = await request(srv)
        .post("/api/v1/auth/login")
        .send({ email: "naoexiste@auth.local", senha: "123" });
      expect(resEmailInexistente.status).toBe(401);
      expect(resEmailInexistente.body.erro.mensagem).toBe("E-mail ou senha inválidos");

      const resSenhaErrada = await request(srv)
        .post("/api/v1/auth/login")
        .send({ email: "gestor@auth.local", senha: "errada" });
      expect(resSenhaErrada.status).toBe(401);
      expect(resSenhaErrada.body.erro.mensagem).toBe("E-mail ou senha inválidos");

      // Login válido sem header CSRF funciona e devolve cookie HttpOnly
      const agenteA = request.agent(srv);
      const resLoginA = await agenteA
        .post("/api/v1/auth/login")
        .send({ email: "gestor@auth.local", senha: "SenhaGestor!2026" });
      expect(resLoginA.status).toBe(200);
      expect(resLoginA.body.csrf).toBeTruthy();
      expect(resLoginA.body.usuario).not.toHaveProperty("senha_hash");
      const setCookie = resLoginA.headers["set-cookie"]?.[0] ?? "";
      expect(setCookie).toContain("pinciara_sid=");
      expect(setCookie).toContain("HttpOnly");
      expect(setCookie).toContain("SameSite=Lax");

      const csrfA = resLoginA.body.csrf as string;

      // GET /auth/sessao retorna sessão
      const resSessao = await agenteA.get("/api/v1/auth/sessao");
      expect(resSessao.status).toBe(200);
      expect(resSessao.body.usuario.email).toBe("gestor@auth.local");
      expect(resSessao.body.csrf).toBe(csrfA);

      // POST autenticado sem X-CSRF-Token -> CSRF_INVALIDO (403)
      const resSemCsrf = await agenteA.post("/api/v1/usuarios").send({
        nome: "Sem Csrf",
        email: "semcsrf@auth.local",
        perfil: "comercial",
      });
      expect(resSemCsrf.status).toBe(403);
      expect(resSemCsrf.body.erro.codigo).toBe("CSRF_INVALIDO");

      // POST com X-CSRF-Token válido funciona
      const resComCsrf = await agenteA.post("/api/v1/usuarios").set("X-CSRF-Token", csrfA).send({
        nome: "Com Csrf",
        email: "comcsrf@auth.local",
        perfil: "comercial",
      });
      expect(resComCsrf.status).toBe(201);

      // Abre segunda sessão B para o mesmo usuário
      const agenteB = request.agent(srv);
      const resLoginB = await agenteB
        .post("/api/v1/auth/login")
        .send({ email: "gestor@auth.local", senha: "SenhaGestor!2026" });
      expect(resLoginB.status).toBe(200);

      // Troca de senha em A revoga sessão B e mantém A ativa
      const resTroca = await agenteA
        .post("/api/v1/auth/trocar-senha")
        .set("X-CSRF-Token", csrfA)
        .send({
          senhaAtual: "SenhaGestor!2026",
          senhaNova: "NovaSenhaGestor!2026",
        });
      expect(resTroca.status).toBe(200);

      const resBDepois = await agenteB.get("/api/v1/auth/sessao");
      expect(resBDepois.status).toBe(401);

      const resADepois = await agenteA.get("/api/v1/auth/sessao");
      expect(resADepois.status).toBe(200);

      // Avança relógio +12h01m -> sessão A expira (401)
      agoraAtual = new Date("2026-11-18T00:01:00.000Z");
      const resExpirada = await agenteA.get("/api/v1/auth/sessao");
      expect(resExpirada.status).toBe(401);

      // Novo login e logout explícito revoga sessão
      const agenteC = request.agent(srv);
      const resLoginC = await agenteC
        .post("/api/v1/auth/login")
        .send({ email: "gestor@auth.local", senha: "NovaSenhaGestor!2026" });
      expect(resLoginC.status).toBe(200);
      const csrfC = resLoginC.body.csrf as string;

      const resLogout = await agenteC.post("/api/v1/auth/logout").set("X-CSRF-Token", csrfC);
      expect(resLogout.status).toBe(200);

      const resCDepois = await agenteC.get("/api/v1/auth/sessao");
      expect(resCDepois.status).toBe(401);
    } finally {
      await app.close();
    }
  });

  it("bloqueia usuário inativo no login e revoga sessões ao desativar usuário", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Principal",
      email: "gestor2@auth.local",
      senha: "SenhaGestor!2026",
    });

    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(BANCO_KYSELY)
      .useValue(db)
      .overrideProvider(RELOGIO_TOKEN)
      .useValue(relogioTeste)
      .compile();

    const app = modulo.createNestApplication();
    configurarAplicacaoNest(app);
    await app.init();

    try {
      const srv = app.getHttpServer();
      const agenteGestor = request.agent(srv);
      const loginGestor = await agenteGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor2@auth.local", senha: "SenhaGestor!2026" });
      const csrfGestor = loginGestor.body.csrf as string;

      // Cria operador comercial com senha temporária
      const resCriado = await agenteGestor
        .post("/api/v1/usuarios")
        .set("X-CSRF-Token", csrfGestor)
        .send({ nome: "Corretor", email: "corretor@auth.local", perfil: "comercial" });
      const idCorretor = resCriado.body.usuario.id as number;
      const senhaTemp = resCriado.body.senhaTemporaria as string;

      // Corretor loga e tem trocar_senha = true -> rota protegida comum bloqueia até trocar senha
      const agenteCorretor = request.agent(srv);
      const loginCorretor = await agenteCorretor
        .post("/api/v1/auth/login")
        .send({ email: "corretor@auth.local", senha: senhaTemp });
      expect(loginCorretor.status).toBe(200);
      expect(loginCorretor.body.usuario.trocar_senha).toBe(true);

      const resBloqueadoTemp = await agenteCorretor.get("/api/v1/usuarios");
      expect(resBloqueadoTemp.status).toBe(403);

      // Gestor desativa corretor -> sessões do corretor são revogadas e novo login falha
      await agenteGestor
        .post(`/api/v1/usuarios/${idCorretor}/desativar`)
        .set("X-CSRF-Token", csrfGestor);

      const resSessaoCorretor = await agenteCorretor.get("/api/v1/auth/sessao");
      expect(resSessaoCorretor.status).toBe(401);

      const resLoginInativo = await request(srv)
        .post("/api/v1/auth/login")
        .send({ email: "corretor@auth.local", senha: senhaTemp });
      expect(resLoginInativo.status).toBe(401);
      expect(resLoginInativo.body.erro.mensagem).toBe("E-mail ou senha inválidos");
    } finally {
      await app.close();
    }
  });
});
