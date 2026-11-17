import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { criarPrimeiroGestor } from "../../src/nucleo/usuarios/criar-gestor.js";
import { criarBanco, fecharPool, obterUrlBancoTeste } from "../../src/shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../src/shared-kernel/banco.module.js";
import {
  hashSenha,
  verificarSenha,
  verificarSenhaComTempoConstante,
} from "../../src/shared-kernel/senha.js";

function carregarEnvRaiz(): void {
  const caminhoEnv = resolve(process.cwd(), "../../.env");
  const caminhoEnvAtual = resolve(process.cwd(), ".env");
  const alvo = existsSync(caminhoEnv) ? caminhoEnv : caminhoEnvAtual;
  if (existsSync(alvo) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(alvo);
  }
}

carregarEnvRaiz();

describe("0003_usuarios — usuários, argon2id e create-admin", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  beforeEach(async () => {
    await sql`TRUNCATE TABLE public.sessoes, public.usuarios RESTART IDENTITY CASCADE`.execute(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("gera e verifica hash argon2id com parâmetros fixos e suporta verificação com hash falso", async () => {
    const hash = await hashSenha("SenhaForte123!");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verificarSenha(hash, "SenhaForte123!")).toBe(true);
    expect(await verificarSenha(hash, "SenhaErrada")).toBe(false);
    expect(await verificarSenhaComTempoConstante(null, "QualquerSenha")).toBe(false);
  });

  it("create-admin cria primeiro gestor, recusa segunda execução sem --forcar e aceita com --forcar", async () => {
    const criado = await criarPrimeiroGestor(
      db,
      {
        nome: "Gestor Exemplo",
        email: "Gestor@Exemplo.Local",
        senha: "SenhaSegura!2026",
      },
      { forcar: false },
    );

    expect(criado.email).toBe("gestor@exemplo.local");
    expect(criado.perfil).toBe("gestor");
    expect(criado.trocar_senha).toBe(false);

    // Segunda execução sem --forcar recusa
    await expect(
      criarPrimeiroGestor(
        db,
        {
          nome: "Outro Gestor",
          email: "outro@exemplo.local",
          senha: "OutraSenha!2026",
        },
        { forcar: false },
      ),
    ).rejects.toThrow(/gestor/i);

    // Com --forcar permite criar outro gestor
    const segundo = await criarPrimeiroGestor(
      db,
      {
        nome: "Segundo Gestor",
        email: "segundo@exemplo.local",
        senha: "OutraSenha!2026",
      },
      { forcar: true },
    );
    expect(segundo.perfil).toBe("gestor");
  });

  it("CRUD de usuários nunca vaza senha ou senha_hash em resposta ou log e força trocar_senha", async () => {
    const logs: string[] = [];
    const spyLog = vi.spyOn(console, "log").mockImplementation((msg: unknown) => {
      logs.push(String(msg));
    });

    await criarPrimeiroGestor(db, {
      nome: "Gestor Teste",
      email: "gestor@pinciara.local",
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
      const agente = request.agent(srv);
      const login = await agente
        .post("/api/v1/auth/login")
        .send({ email: "gestor@pinciara.local", senha: "SenhaGestor!2026" });
      expect(login.status).toBe(200);
      const csrf = login.body.csrf as string;

      const resCriar = await agente.post("/api/v1/usuarios").set("X-CSRF-Token", csrf).send({
        nome: "Maria Financeiro",
        email: "Maria@Pinciara.Local",
        perfil: "financeiro",
        telefone: "21999990001",
      });
      expect(resCriar.status).toBe(201);
      expect(resCriar.body.usuario).toMatchObject({
        nome: "Maria Financeiro",
        email: "maria@pinciara.local",
        perfil: "financeiro",
        ativo: true,
        trocar_senha: true,
      });
      expect(resCriar.body.usuario).not.toHaveProperty("senha_hash");
      expect(resCriar.body.usuario).not.toHaveProperty("senha");
      expect(typeof resCriar.body.senhaTemporaria).toBe("string");
      expect(resCriar.body.senhaTemporaria.length).toBeGreaterThanOrEqual(12);

      const id = resCriar.body.usuario.id as number;
      const senhaTemp1 = resCriar.body.senhaTemporaria as string;

      // E-mail duplicado case-insensitive é recusado
      const resDup = await agente.post("/api/v1/usuarios").set("X-CSRF-Token", csrf).send({
        nome: "Duplicada",
        email: "MARIA@pinciara.local",
        perfil: "comercial",
      });
      expect(resDup.status).toBe(422);

      // Listagem não inclui senha_hash nem senhaTemporaria
      const resListar = await agente.get("/api/v1/usuarios");
      expect(resListar.status).toBe(200);
      expect(resListar.body.dados).toHaveLength(2);
      for (const item of resListar.body.dados as Array<Record<string, unknown>>) {
        expect(item).not.toHaveProperty("senha_hash");
        expect(item).not.toHaveProperty("senhaTemporaria");
      }

      // Atualiza nome/perfil
      const resPatch = await agente
        .patch(`/api/v1/usuarios/${id}`)
        .set("X-CSRF-Token", csrf)
        .send({ nome: "Maria Atualizada", perfil: "administrativo" });
      expect(resPatch.status).toBe(200);
      expect(resPatch.body).toMatchObject({
        nome: "Maria Atualizada",
        perfil: "administrativo",
      });

      // Desativa e reativa
      const resDesativar = await agente
        .post(`/api/v1/usuarios/${id}/desativar`)
        .set("X-CSRF-Token", csrf);
      expect(resDesativar.status).toBe(200);
      expect(resDesativar.body.ativo).toBe(false);

      const resAtivar = await agente
        .post(`/api/v1/usuarios/${id}/ativar`)
        .set("X-CSRF-Token", csrf);
      expect(resAtivar.status).toBe(200);
      expect(resAtivar.body.ativo).toBe(true);

      // Nova senha temporária
      const resTemp = await agente
        .post(`/api/v1/usuarios/${id}/senha-temporaria`)
        .set("X-CSRF-Token", csrf);
      expect(resTemp.status).toBe(200);
      expect(typeof resTemp.body.senhaTemporaria).toBe("string");
      expect(resTemp.body.senhaTemporaria).not.toBe(senhaTemp1);

      const noBanco = await db
        .selectFrom("usuarios")
        .select(["trocar_senha", "senha_hash"])
        .where("id", "=", id)
        .executeTakeFirstOrThrow();
      expect(noBanco.trocar_senha).toBe(true);
      expect(await verificarSenha(noBanco.senha_hash, resTemp.body.senhaTemporaria)).toBe(true);

      const todosLogs = logs.join("\n");
      expect(todosLogs).not.toContain(senhaTemp1);
      expect(todosLogs).not.toContain(resTemp.body.senhaTemporaria);
      expect(todosLogs).not.toContain(noBanco.senha_hash);
    } finally {
      spyLog.mockRestore();
      await app.close();
    }
  });
});
