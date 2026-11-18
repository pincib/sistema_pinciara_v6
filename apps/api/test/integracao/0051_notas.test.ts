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

function carregarEnvRaiz(): void {
  const caminhoEnv = resolve(process.cwd(), "../../.env");
  const caminhoEnvAtual = resolve(process.cwd(), ".env");
  const alvo = existsSync(caminhoEnv) ? caminhoEnv : caminhoEnvAtual;
  if (existsSync(alvo) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(alvo);
  }
}

carregarEnvRaiz();

describe("8.3 — Notas em árvore, Tiptap JSON validado, versões imutáveis e restauração preservando filho arquivado", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("valida JSON de blocos, mantém versões imutáveis e ao restaurar pai não reativa filho arquivado", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Notas",
      email: "gestor@notas.local",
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
        .send({ email: "gestor@notas.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      // 1. Conteúdo inválido recusado (ex.: tipo de bloco desconhecido ou formato fora de Tiptap)
      const inv = await ag
        .post("/api/v1/notas")
        .set("X-CSRF-Token", csrf)
        .send({
          titulo: "Nota inválida",
          conteudo: { type: "doc", content: [{ type: "scriptMalicioso" }] },
        });
      expect(inv.status).toBe(400);

      // 2. Criar nota pai e dois filhos (um ativo e um arquivado de propósito)
      const pai = await ag
        .post("/api/v1/notas")
        .set("X-CSRF-Token", csrf)
        .send({
          titulo: "Manual Operacional",
          conteudo: {
            type: "doc",
            content: [{ type: "paragraph", content: [{ type: "text", text: "Versão 1" }] }],
          },
        });
      expect(pai.status).toBe(201);
      expect(pai.body.versao).toBe(1);

      const filhoAtivo = await ag.post("/api/v1/notas").set("X-CSRF-Token", csrf).send({
        parent_id: pai.body.id,
        titulo: "Subnota Ativa",
      });
      const filhoArquivado = await ag.post("/api/v1/notas").set("X-CSRF-Token", csrf).send({
        parent_id: pai.body.id,
        titulo: "Subnota Arquivada",
      });
      expect(filhoAtivo.status).toBe(201);
      expect(filhoArquivado.status).toBe(201);

      // Arquivar filhoArquivado de propósito
      const arq = await ag
        .post(`/api/v1/notas/${filhoArquivado.body.id}/arquivar`)
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(arq.status).toBe(200);
      expect(arq.body.estado).toBe("arquivada");
      expect(arq.body.arquivado_em).toBeTruthy();

      // 3. Editar nota pai gera v2 e restaurar v1 gera v3; nota_versoes bloqueia mutação SQL
      const edit = await ag
        .patch(`/api/v1/notas/${pai.body.id}`)
        .set("X-CSRF-Token", csrf)
        .send({
          versao: 1,
          titulo: "Manual Operacional v2",
          conteudo: {
            type: "doc",
            content: [{ type: "paragraph", content: [{ type: "text", text: "Versão 2" }] }],
          },
        });
      expect(edit.status).toBe(200);
      expect(edit.body.versao).toBe(2);

      const restV1 = await ag
        .post(`/api/v1/notas/${pai.body.id}/versoes/1/restaurar`)
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(restV1.status).toBe(200);
      expect(restV1.body.versao).toBe(3);
      expect(restV1.body.titulo).toBe("Manual Operacional");

      const versoes = await ag.get(`/api/v1/notas/${pai.body.id}/versoes`);
      expect(versoes.status).toBe(200);
      expect(versoes.body.dados).toHaveLength(3);

      await expect(
        sql`UPDATE public.nota_versoes SET titulo = 'Adulterado' WHERE nota_id = ${pai.body.id}`.execute(
          db,
        ),
      ).rejects.toThrow();

      // 4. Mandar pai para a lixeira e restaurar pela lixeira -> filhoAtivo volta 'ativa', filhoArquivado continua 'arquivada'
      const delPai = await ag.delete(`/api/v1/notas/${pai.body.id}`).set("X-CSRF-Token", csrf);
      expect(delPai.status).toBe(204);

      const restLixeira = await ag
        .post(`/api/v1/lixeira/nota/${pai.body.id}/restaurar`)
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(restLixeira.status).toBe(200);

      const buscaPai = await ag.get(`/api/v1/notas/${pai.body.id}`);
      const buscaFilhoAtivo = await ag.get(`/api/v1/notas/${filhoAtivo.body.id}`);
      const buscaFilhoArq = await ag.get(`/api/v1/notas/${filhoArquivado.body.id}`);
      expect(buscaPai.body.estado).toBe("ativa");
      expect(buscaFilhoAtivo.body.estado).toBe("ativa");
      expect(buscaFilhoArq.body.estado).toBe("arquivada");
      expect(buscaFilhoArq.body.arquivado_em).toBeTruthy();

      // 5. Ciclo proibido em mover
      const ciclo = await ag
        .post(`/api/v1/notas/${pai.body.id}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({ parentId: filhoAtivo.body.id });
      expect(ciclo.status).toBe(422);

      // Favorito
      const fav = await ag
        .post(`/api/v1/notas/${pai.body.id}/favorito`)
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(fav.status).toBe(200);
      expect(fav.body.favorita).toBe(true);
    } finally {
      await app.close();
    }
  });
});
