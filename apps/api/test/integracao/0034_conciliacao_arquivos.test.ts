import { existsSync, readFileSync } from "node:fs";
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

describe("5.1 — Upload de arquivos bancários (CNAB/OFX) com unicidade por SHA-256", () => {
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

  it("importa arquivo OFX sintético identificando candidatas e ignoradas, e recusa reenvio do mesmo SHA-256", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Conciliacao",
      email: "gestor@concil.local",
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
        .send({ email: "gestor@concil.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const conteudoOfx = readFileSync(
        resolve(process.cwd(), "test/fixtures/ofx-sintetico.ofx"),
        "utf8",
      );

      const upload = await ag.post("/api/v1/conciliacao/arquivos").set("X-CSRF-Token", csrf).send({
        nome_arquivo: "extrato-abril-2026.ofx",
        formato: "ofx",
        conteudo: conteudoOfx,
      });
      expect(upload.status).toBe(201);
      expect(upload.body.arquivo.formato).toBe("ofx");
      expect(upload.body.arquivo.candidatas_baixa).toBe(2);
      expect(upload.body.arquivo.ignoradas).toBe(1);
      expect(upload.body.itens).toHaveLength(3);

      // Reenvio com mesmo conteúdo (mesmo SHA-256) deve ser recusado
      const duplicado = await ag
        .post("/api/v1/conciliacao/arquivos")
        .set("X-CSRF-Token", csrf)
        .send({
          nome_arquivo: "extrato-abril-copia.ofx",
          formato: "ofx",
          conteudo: conteudoOfx,
        });
      expect(duplicado.status).toBe(422);
    } finally {
      await app.close();
    }
  });
});
