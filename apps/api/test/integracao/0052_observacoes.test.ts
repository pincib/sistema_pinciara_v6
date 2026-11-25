import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { type Kysely, sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import * as mig0051 from "../../db/migrations/0051_produtividade_observacoes.js";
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

describe("Produtividade — Observações em cards e eventos", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("cria, lista, impede exclusão alheia e bloqueia acesso a evento privado de outro usuário", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Obs",
      email: "gestor@obs.local",
      senha: "SenhaGestor!2026",
    });

    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(BANCO_KYSELY)
      .useValue(db)
      .compile();

    const app = modulo.createNestApplication();
    configurarAplicacaoNest(app);
    await app.init();

    try {
      const srv = app.getHttpServer();
      const agA = request.agent(srv);
      const loginA = await agA
        .post("/api/v1/auth/login")
        .send({ email: "gestor@obs.local", senha: "SenhaGestor!2026" });
      expect(loginA.status).toBe(200);
      const csrfA = loginA.body.csrf as string;

      // Criar segundo usuário e liberar produtividade na matriz
      await agA
        .put("/api/v1/perfis/matriz")
        .set("X-CSRF-Token", csrfA)
        .send({
          itens: [
            { perfil: "comercial", modulo: "produtividade", acao: "ler", permitido: true },
            { perfil: "comercial", modulo: "produtividade", acao: "escrever", permitido: true },
          ],
        });

      const uB = await agA.post("/api/v1/usuarios").set("X-CSRF-Token", csrfA).send({
        nome: "Comercial Obs",
        email: "comercial@obs.local",
        perfil: "comercial",
      });
      expect(uB.status).toBe(201);

      const agB = request.agent(srv);
      const loginTmpB = await agB
        .post("/api/v1/auth/login")
        .send({ email: "comercial@obs.local", senha: uB.body.senhaTemporaria });
      expect(loginTmpB.status).toBe(200);
      await agB
        .post("/api/v1/auth/trocar-senha")
        .set("X-CSRF-Token", loginTmpB.body.csrf)
        .send({ senhaAtual: uB.body.senhaTemporaria, senhaNova: "SenhaComercial!2026" });
      const sessaoB = await agB.get("/api/v1/auth/sessao");
      expect(sessaoB.status).toBe(200);
      const csrfB = sessaoB.body.csrf as string;

      // Criar quadro, coluna, card
      const quadro = await agA
        .post("/api/v1/kanban/quadros")
        .set("X-CSRF-Token", csrfA)
        .send({ nome: "Quadro Obs", tipo: "tarefas" });
      expect(quadro.status).toBe(201);

      const col = await agA
        .post(`/api/v1/kanban/quadros/${quadro.body.id}/colunas`)
        .set("X-CSRF-Token", csrfA)
        .send({ nome: "A fazer" });
      expect(col.status).toBe(201);

      const card = await agA
        .post(`/api/v1/kanban/quadros/${quadro.body.id}/cards`)
        .set("X-CSRF-Token", csrfA)
        .send({ coluna_id: col.body.id, titulo: "Card com obs" });
      expect(card.status).toBe(201);

      // Criar observação no card por A
      const obsCard = await agA
        .post(`/api/v1/kanban/cards/${card.body.id}/observacoes`)
        .set("X-CSRF-Token", csrfA)
        .send({ texto: "  Primeira nota no card  " });
      expect(obsCard.status).toBe(201);
      expect(obsCard.body.texto).toBe("Primeira nota no card");

      // Listar observações do card
      const listCard = await agB.get(`/api/v1/kanban/cards/${card.body.id}/observacoes`);
      expect(listCard.status).toBe(200);
      expect(listCard.body.dados).toHaveLength(1);

      // Usuário B não pode excluir observação de A
      const delAlheia = await agB
        .delete(`/api/v1/produtividade/observacoes/${obsCard.body.id}`)
        .set("X-CSRF-Token", csrfB);
      expect(delAlheia.status).toBe(403);

      // Usuário A exclui a própria observação
      const delPropria = await agA
        .delete(`/api/v1/produtividade/observacoes/${obsCard.body.id}`)
        .set("X-CSRF-Token", csrfA);
      expect(delPropria.status).toBe(204);

      // Evento privado de A
      const evPrivado = await agA.post("/api/v1/agenda/eventos").set("X-CSRF-Token", csrfA).send({
        titulo: "Privado A",
        inicio: "2026-11-25T10:00:00.000Z",
        fim: "2026-11-25T11:00:00.000Z",
        visibilidade: "privado",
      });
      expect(evPrivado.status).toBe(201);
      const evId = evPrivado.body.evento.id as number;

      // Usuário B não pode ler nem criar observação em evento privado de A
      const obsEvNegado = await agB.get(`/api/v1/agenda/eventos/${evId}/observacoes`);
      expect(obsEvNegado.status).toBe(404);

      const criarEvNegado = await agB
        .post(`/api/v1/agenda/eventos/${evId}/observacoes`)
        .set("X-CSRF-Token", csrfB)
        .send({ texto: "Tentativa IDOR" });
      expect(criarEvNegado.status).toBe(404);

      // Usuário A cria observação no evento privado
      const obsEvA = await agA
        .post(`/api/v1/agenda/eventos/${evId}/observacoes`)
        .set("X-CSRF-Token", csrfA)
        .send({ texto: "Obs privada" });
      expect(obsEvA.status).toBe(201);
    } finally {
      await app.close();
    }

    // Reversibilidade da migração 0051
    const dbUnknown = db as unknown as Kysely<unknown>;
    await mig0051.down(dbUnknown);
    await mig0051.up(dbUnknown);
  });
});
