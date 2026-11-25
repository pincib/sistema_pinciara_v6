import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { FeriadosService } from "../../src/financeiro/feriados/feriados.service.js";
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

describe("4.1 — Feriados nacionais/Niterói e cálculo de vencimento efetivo", () => {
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

  it("carrega feriados iniciais, respeita 29-31/fev, pula fds/feriados e permite PUT por quem gerencia", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Feriados",
      email: "gestor@feriados.local",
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
        .send({ email: "gestor@feriados.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      // Carga inicial traz feriados nacionais, estaduais RJ e municipais de Niterói (ex.: 2026-06-24 e 2026-11-22)
      const resLista = await ag.get("/api/v1/financeiro/feriados?ano=2026");
      expect(resLista.status).toBe(200);
      const datas2026 = (resLista.body.dados as Array<{ data: string }>).map((f) => f.data);
      expect(datas2026).toContain("2026-01-01");
      expect(datas2026).toContain("2026-04-23"); // São Jorge RJ
      expect(datas2026).toContain("2026-06-24"); // São João (Niterói)
      expect(datas2026).toContain("2026-11-20"); // Consciência Negra nacional
      expect(datas2026).toContain("2026-11-22"); // Aniversário Niterói

      const feriadosSvc = app.get(FeriadosService);

      // 31/jan em dia útil (2025-01-31 é sexta) vence 31/jan sem antecipar
      expect(await feriadosSvc.calcularVencimentoEfetivoDb("2025-01", 31)).toBe("2025-01-31");
      // Dia 30 em fevereiro 2025 (não bissexto, 28 é sexta) vence 2025-02-28
      expect(await feriadosSvc.calcularVencimentoEfetivoDb("2025-02", 30)).toBe("2025-02-28");
      // Dia 30 em fevereiro 2024 (bissexto, 29 é quinta) vence 2024-02-29
      expect(await feriadosSvc.calcularVencimentoEfetivoDb("2024-02", 30)).toBe("2024-02-29");
      // Dia 7 que cai no sábado (2026-02-07) vai para segunda 2026-02-09
      expect(await feriadosSvc.calcularVencimentoEfetivoDb("2026-02", 7)).toBe("2026-02-09");
      // Feriado nacional sexta 2026-05-01 é pulado -> segunda 2026-05-04
      expect(await feriadosSvc.calcularVencimentoEfetivoDb("2026-05", 1)).toBe("2026-05-04");
      // Feriado municipal Niterói quarta 2026-06-24 é pulado -> quinta 2026-06-25
      expect(await feriadosSvc.calcularVencimentoEfetivoDb("2026-06", 24)).toBe("2026-06-25");

      // PUT /financeiro/feriados atualiza ano 2028
      const resPut = await ag
        .put("/api/v1/financeiro/feriados")
        .set("X-CSRF-Token", csrf)
        .send({
          ano: 2028,
          feriados: [
            { data: "2028-01-01", descricao: "Confraternização Universal", tipo: "nacional" },
            { data: "2028-06-24", descricao: "São João Niterói", tipo: "municipal" },
          ],
        });
      expect(resPut.status).toBe(200);
      expect(resPut.body.total).toBe(2);

      const resLista2028 = await ag.get("/api/v1/financeiro/feriados?ano=2028");
      expect(resLista2028.status).toBe(200);
      expect(resLista2028.body.total).toBe(2);
    } finally {
      await app.close();
    }
  });
});
