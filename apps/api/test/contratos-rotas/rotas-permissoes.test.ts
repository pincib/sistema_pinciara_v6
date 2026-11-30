import "reflect-metadata";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Controller, Get, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { sql } from "kysely";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { verificarContratoRotasApp } from "../../src/nucleo/modulos.registry.js";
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

@Controller("rota-sem-permissao")
class RotaSemPermissaoController {
  @Get()
  insegura(): { ok: boolean } {
    return { ok: true };
  }
}

@Module({
  controllers: [RotaSemPermissaoController],
})
class ModuloInseguro {}

describe("Contrato de rotas: nenhuma rota sobe sem permissão declarada", () => {
  it("todas as rotas de AppModule possuem declaração explícita de permissão ou acesso público", async () => {
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const rotas = verificarContratoRotasApp(modulo);
    expect(rotas.length).toBeGreaterThan(0);
    expect(rotas.some((r) => r.caminho.includes("health") && r.publica)).toBe(true);
    await modulo.close();
  });

  it("falha se existir rota sem permissão declarada", async () => {
    const modulo = await Test.createTestingModule({
      imports: [ModuloInseguro],
    }).compile();

    expect(() => verificarContratoRotasApp(modulo)).toThrow(/sem permissão declarada/i);
    await modulo.close();
  });

  it("A-6.2: matriz HTTP perfil × rota aplica 200/403/401 sem 500", async () => {
    const { db, pool } = criarBanco(obterUrlBancoTeste());
    try {
      await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
      await sql`CREATE SCHEMA public`.execute(db);
      await migrarAteUltima(db);

      await criarPrimeiroGestor(db, {
        nome: "Gestor Matriz",
        email: "gestor@matriz.local",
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
          .send({ email: "gestor@matriz.local", senha: "SenhaGestor!2026" });
        const csrfGestor = loginGestor.body.csrf as string;

        const resComercial = await agGestor
          .post("/api/v1/usuarios")
          .set("X-CSRF-Token", csrfGestor)
          .send({
            nome: "Comercial Matriz",
            email: "comercial@matriz.local",
            perfil: "comercial",
          });
        const agComercial = request.agent(srv);
        const loginCom = await agComercial
          .post("/api/v1/auth/login")
          .send({ email: "comercial@matriz.local", senha: resComercial.body.senhaTemporaria });
        await agComercial
          .post("/api/v1/auth/trocar-senha")
          .set("X-CSRF-Token", loginCom.body.csrf)
          .send({
            senhaAtual: resComercial.body.senhaTemporaria,
            senhaNova: "SenhaCom!2026Valid",
          });

        // Pública / Health com SELECT 1 (A-8.7)
        const health = await request(srv).get("/api/v1/health");
        expect(health.status).toBe(200);
        expect(health.body.ok).toBe(true);
        expect(health.body.banco).toBe("ok");

        // Cron sem segredo -> 401
        expect((await request(srv).get("/api/v1/jobs/executar-diario")).status).toBe(401);

        // Anônimo em rota autenticada -> 401
        expect((await request(srv).get("/api/v1/usuarios")).status).toBe(401);
        expect((await request(srv).get("/api/v1/imoveis")).status).toBe(401);

        // Gestor -> 200 nas rotas administrativas e operacionais ativas; 404 nos módulos desligados
        const rotasGestor = [
          "/api/v1/usuarios",
          "/api/v1/auditoria",
          "/api/v1/imoveis",
          "/api/v1/pessoas",
          "/api/v1/leads",
          "/api/v1/placas",
          "/api/v1/kanban/quadros",
          "/api/v1/indicadores/comercial",
        ];
        for (const rota of rotasGestor) {
          const r = await agGestor.get(rota);
          expect(r.status, `gestor GET ${rota}`).toBe(200);
        }

        for (const rotaDesligada of ["/api/v1/contratos", "/api/v1/financeiro/cobrancas"]) {
          const r = await agGestor.get(rotaDesligada);
          expect(r.status, `gestor GET ${rotaDesligada} desligado`).toBe(404);
        }

        // Comercial = gestor fora de Fin/Adm e módulos exclusivos do gestor (nucleo/usuarios/auditoria)
        for (const rota of [
          "/api/v1/imoveis",
          "/api/v1/pessoas",
          "/api/v1/leads",
          "/api/v1/placas",
          "/api/v1/kanban/quadros",
          "/api/v1/indicadores/comercial",
        ]) {
          const r = await agComercial.get(rota);
          expect(r.status, `comercial GET ${rota}`).toBe(200);
        }
        for (const rotaGestorExclusiva of [
          "/api/v1/usuarios",
          "/api/v1/auditoria",
          "/api/v1/perfis/matriz",
          "/api/v1/indicadores/financeiro",
        ]) {
          const rf = await agComercial.get(rotaGestorExclusiva);
          expect(rf.status, `comercial GET ${rotaGestorExclusiva}`).toBe(403);
        }
      } finally {
        await app.close();
      }
    } finally {
      await fecharPool(db, pool);
    }
  });
});
