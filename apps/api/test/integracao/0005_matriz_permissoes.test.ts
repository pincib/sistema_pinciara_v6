import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Controller, Get, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { Modulo, Permite } from "../../src/nucleo/modulos.registry.js";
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

@Modulo("nucleo")
@Controller("teste-permissoes")
class TestePermissoesController {
  @Get("ler")
  @Permite("nucleo", "ler")
  ler(): { acao: string } {
    return { acao: "ler" };
  }

  @Get("escrever")
  @Permite("nucleo", "escrever")
  escrever(): { acao: string } {
    return { acao: "escrever" };
  }

  @Get("gerenciar")
  @Permite("nucleo", "gerenciar")
  gerenciar(): { acao: string } {
    return { acao: "gerenciar" };
  }
}

@Module({
  imports: [AppModule],
  controllers: [TestePermissoesController],
})
class ModuloTestePermissoes {}

describe("0005_matriz_permissoes — matriz de permissões e PermissoesGuard", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  beforeEach(async () => {
    await sql`
      TRUNCATE TABLE public.matriz_permissoes, public.sessoes, public.usuarios
      RESTART IDENTITY CASCADE
    `.execute(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("nega por padrão sem linha na matriz, aplica hierarquia gerenciar > escrever > ler e protege gestor", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Matriz",
      email: "gestor@matriz.local",
      senha: "SenhaGestor!2026",
    });

    const hashOperador = await hashSenha("SenhaOperador!2026");
    await db
      .insertInto("usuarios")
      .values([
        {
          nome: "Comercial Teste",
          email: "comercial@matriz.local",
          telefone: null,
          perfil: "financeiro",
          senha_hash: hashOperador,
          ativo: true,
          trocar_senha: false,
          cor_tema: null,
          deletado_em: null,
        },
        {
          nome: "Admin Teste",
          email: "admin@matriz.local",
          telefone: null,
          perfil: "administrativo",
          senha_hash: hashOperador,
          ativo: true,
          trocar_senha: false,
          cor_tema: null,
          deletado_em: null,
        },
      ])
      .execute();

    const modulo = await Test.createTestingModule({
      imports: [ModuloTestePermissoes],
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
        .send({ email: "gestor@matriz.local", senha: "SenhaGestor!2026" });
      const csrfGestor = loginGestor.body.csrf as string;

      const agComercial = request.agent(srv);
      const loginComercial = await agComercial
        .post("/api/v1/auth/login")
        .send({ email: "comercial@matriz.local", senha: "SenhaOperador!2026" });
      const csrfComercial = loginComercial.body.csrf as string;

      const agAdmin = request.agent(srv);
      await agAdmin
        .post("/api/v1/auth/login")
        .send({ email: "admin@matriz.local", senha: "SenhaOperador!2026" });

      // Gestor sempre passa mesmo sem linhas na matriz
      expect((await agGestor.get("/api/v1/teste-permissoes/gerenciar")).status).toBe(200);
      expect((await agGestor.get("/api/v1/perfis/matriz")).status).toBe(200);

      // Sem linha na matriz = negado (403)
      expect((await agComercial.get("/api/v1/teste-permissoes/ler")).status).toBe(403);
      expect((await agComercial.get("/api/v1/perfis/matriz")).status).toBe(403);

      // Não-gestor não edita matriz (403)
      const tentativaEdit = await agComercial
        .put("/api/v1/perfis/matriz")
        .set("X-CSRF-Token", csrfComercial)
        .send({
          itens: [{ perfil: "financeiro", modulo: "nucleo", acao: "ler", permitido: true }],
        });
      expect(tentativaEdit.status).toBe(403);

      // Gestor não pode remover próprio acesso (422)
      const removerGestor = await agGestor
        .put("/api/v1/perfis/matriz")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          itens: [{ perfil: "gestor", modulo: "nucleo", acao: "gerenciar", permitido: false }],
        });
      expect(removerGestor.status).toBe(422);

      // Não pode conceder indicador gerencial para não-gestor (422)
      const darIndicador = await agGestor
        .put("/api/v1/perfis/matriz")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          itens: [
            {
              perfil: "financeiro",
              modulo: "indicador_financeiro",
              acao: "ler",
              permitido: true,
            },
          ],
        });
      expect(darIndicador.status).toBe(422);

      // Grava escrever=true para comercial em nucleo, e gerenciar=true para administrativo em nucleo
      const gravar = await agGestor
        .put("/api/v1/perfis/matriz")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          itens: [
            { perfil: "financeiro", modulo: "nucleo", acao: "escrever", permitido: true },
            { perfil: "administrativo", modulo: "nucleo", acao: "gerenciar", permitido: true },
          ],
        });
      expect(gravar.status).toBe(200);

      // escrever inclui ler e escrever, mas NÃO gerenciar
      expect((await agComercial.get("/api/v1/teste-permissoes/ler")).status).toBe(200);
      expect((await agComercial.get("/api/v1/teste-permissoes/escrever")).status).toBe(200);
      expect((await agComercial.get("/api/v1/teste-permissoes/gerenciar")).status).toBe(403);

      // GET /usuarios permanece exclusivo de gestor mesmo com nucleo.ler/gerenciar
      expect((await agComercial.get("/api/v1/usuarios")).status).toBe(403);
      expect((await agGestor.get("/api/v1/usuarios")).status).toBe(200);

      // gerenciar inclui ler, escrever e gerenciar
      expect((await agAdmin.get("/api/v1/teste-permissoes/ler")).status).toBe(200);
      expect((await agAdmin.get("/api/v1/teste-permissoes/escrever")).status).toBe(200);
      expect((await agAdmin.get("/api/v1/teste-permissoes/gerenciar")).status).toBe(200);
    } finally {
      await app.close();
    }
  });
});
