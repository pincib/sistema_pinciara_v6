import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Controller, Get, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { DominioErro } from "@pinciara/shared";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import {
  type ModuleManifest,
  Modulo,
  ModuloAtivoGuard,
  ModulosRegistryService,
  Permite,
} from "../../src/nucleo/modulos.registry.js";
import { criarBanco, fecharPool, obterUrlBancoTeste } from "../../src/shared-kernel/banco.js";
import { BANCO_KYSELY, BancoModule } from "../../src/shared-kernel/banco.module.js";

function carregarEnvRaiz(): void {
  const caminhoEnv = resolve(process.cwd(), "../../.env");
  const caminhoEnvAtual = resolve(process.cwd(), ".env");
  const alvo = existsSync(caminhoEnv) ? caminhoEnv : caminhoEnvAtual;
  if (existsSync(alvo) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(alvo);
  }
}

carregarEnvRaiz();

@Modulo("cadastros")
@Controller("exemplo-cadastros")
class ExemploCadastrosController {
  @Get()
  @Permite("cadastros", "ler")
  listar(): { itens: string[] } {
    return { itens: ["AP00001"] };
  }
}

const MANIFESTO_NUCLEO: ModuleManifest = {
  nome: "nucleo",
  dependeDe: [],
  permissoes: [],
  rotas: [],
};

const MANIFESTO_CADASTROS: ModuleManifest = {
  nome: "cadastros",
  dependeDe: ["nucleo"],
  permissoes: [],
  rotas: [
    { metodo: "GET", caminho: "/api/v1/exemplo-cadastros", modulo: "cadastros", acao: "ler" },
  ],
};

const MANIFESTO_CONTRATOS: ModuleManifest = {
  nome: "contratos",
  dependeDe: ["cadastros"],
  permissoes: [],
  rotas: [],
};

@Module({
  imports: [BancoModule],
  controllers: [ExemploCadastrosController],
  providers: [ModulosRegistryService, { provide: APP_GUARD, useClass: ModuloAtivoGuard }],
})
class ModuloTesteRegistro {}

describe("0002_modulos_ativos — ModuleRegistry e guarda de módulo", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("esconde rotas de módulo desligado com 404 sem apagar dados e recusa desligar com dependente ativo", async () => {
    const modulo = await Test.createTestingModule({
      imports: [ModuloTesteRegistro],
    })
      .overrideProvider(BANCO_KYSELY)
      .useValue(db)
      .compile();

    const registry = modulo.get(ModulosRegistryService);
    registry.registrarManifestos([MANIFESTO_NUCLEO, MANIFESTO_CADASTROS, MANIFESTO_CONTRATOS]);
    await registry.sincronizarNoBanco();
    await registry.ativar("cadastros");
    await registry.ativar("contratos");

    const app = modulo.createNestApplication();
    configurarAplicacaoNest(app);
    await app.init();

    try {
      const srv = app.getHttpServer();

      // Inicialmente ativo → 200
      const resAtivo = await request(srv).get("/api/v1/exemplo-cadastros");
      expect(resAtivo.status).toBe(200);
      expect(resAtivo.body).toEqual({ itens: ["AP00001"] });

      // Tentar desligar cadastros enquanto contratos está ativo → DEPENDENCIA (409) listando contratos
      await expect(registry.desativar("cadastros")).rejects.toMatchObject({
        codigo: "DEPENDENCIA",
        status: 409,
        detalhes: { dependentes: ["contratos"] },
      });

      // Grava um dado de negócio em sequencias para provar que desligar não apaga dados
      await db
        .insertInto("sequencias")
        .values({ prefixo: "CAD_TEST", proximo: 42 })
        .onConflict((oc) => oc.column("prefixo").doNothing())
        .execute();

      // Desliga dependente primeiro, depois cadastros
      await registry.desativar("contratos");
      await registry.desativar("cadastros");

      // Rota de cadastros responde 404 quando módulo está desligado
      const resDesligado = await request(srv).get("/api/v1/exemplo-cadastros");
      expect(resDesligado.status).toBe(404);
      expect(resDesligado.body.erro.codigo).toBe("NAO_ENCONTRADO");

      // Dados no banco permanecem intactos
      const seq = await db
        .selectFrom("sequencias")
        .selectAll()
        .where("prefixo", "=", "CAD_TEST")
        .executeTakeFirst();
      expect(seq?.proximo).toBe(42);

      // Reativar dependente com dependência desligada falha
      await expect(registry.ativar("contratos")).rejects.toBeInstanceOf(DominioErro);

      // Reativar cadastros restaura 200
      await registry.ativar("cadastros");
      const resReativado = await request(srv).get("/api/v1/exemplo-cadastros");
      expect(resReativado.status).toBe(200);
    } finally {
      await app.close();
    }
  });
});
