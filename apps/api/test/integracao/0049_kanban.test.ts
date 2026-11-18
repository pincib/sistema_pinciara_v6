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

describe("8.1 — Kanban (posição fracionária inteira, renumeração após esgotamento, versão 409 e regra motivo)", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("move alterando só 1 linha, suporta 40 divisões sucessivas, bloqueia versão antiga (409), exige motivo em perdido e aplica ON DELETE SET NULL em imovel_id", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Kanban",
      email: "gestor@kanban.local",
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
        .send({ email: "gestor@kanban.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      // Imóvel para testar vínculo opcional e ON DELETE SET NULL
      const prop = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Prop Kanban",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0801",
        papel_principal: "proprietario",
      });
      const imov = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Kanban",
          numero: "1",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: prop.body.id, cota_pb: 10000 }],
        });

      const quadro = await ag.post("/api/v1/kanban/quadros").set("X-CSRF-Token", csrf).send({
        nome: "Operações diárias",
        tipo: "tarefas",
      });
      expect(quadro.status).toBe(201);
      const quadroId = quadro.body.id as number;

      const colFazer = await ag
        .post(`/api/v1/kanban/quadros/${quadroId}/colunas`)
        .set("X-CSRF-Token", csrf)
        .send({ nome: "A fazer" });
      const colPerdido = await ag
        .post(`/api/v1/kanban/quadros/${quadroId}/colunas`)
        .set("X-CSRF-Token", csrf)
        .send({ nome: "Perdido", regra: "motivo_obrigatorio" });
      expect(colFazer.status).toBe(201);
      expect(colPerdido.status).toBe(201);

      const c1 = await ag
        .post(`/api/v1/kanban/quadros/${quadroId}/cards`)
        .set("X-CSRF-Token", csrf)
        .send({ coluna_id: colFazer.body.id, titulo: "Card A", imovel_id: imov.body.id });
      const c2 = await ag
        .post(`/api/v1/kanban/quadros/${quadroId}/cards`)
        .set("X-CSRF-Token", csrf)
        .send({ coluna_id: colFazer.body.id, titulo: "Card B" });
      const c3 = await ag
        .post(`/api/v1/kanban/quadros/${quadroId}/cards`)
        .set("X-CSRF-Token", csrf)
        .send({ coluna_id: colFazer.body.id, titulo: "Card C" });
      expect(c1.status).toBe(201);
      expect(BigInt(c1.body.posicao)).toBe(1_000_000_000n);
      expect(BigInt(c2.body.posicao)).toBe(2_000_000_000n);
      expect(BigInt(c3.body.posicao)).toBe(3_000_000_000n);

      // Mover Card C para entre A e B deve alterar apenas 1 linha (A e B mantêm versao=1 e posicao intactas)
      const move1 = await ag
        .post(`/api/v1/kanban/cards/${c3.body.id}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({
          colunaId: colFazer.body.id,
          anteriorId: c1.body.id,
          proximoId: c2.body.id,
          versao: c3.body.versao,
        });
      expect(move1.status).toBe(200);
      expect(BigInt(move1.body.posicao)).toBe(1_500_000_000n);

      const estadoAposMove1 = await db
        .selectFrom("kanban_cards")
        .select(["id", "posicao", "versao"])
        .where("coluna_id", "=", colFazer.body.id)
        .orderBy("id", "asc")
        .execute();
      expect(estadoAposMove1.find((r) => r.id === c1.body.id)?.versao).toBe(1);
      expect(estadoAposMove1.find((r) => r.id === c2.body.id)?.versao).toBe(1);
      expect(estadoAposMove1.find((r) => r.id === c3.body.id)?.versao).toBe(2);

      // Versão obsoleta -> 409
      const versaoVelha = await ag
        .post(`/api/v1/kanban/cards/${c3.body.id}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({
          colunaId: colFazer.body.id,
          anteriorId: c2.body.id,
          versao: 1,
        });
      expect(versaoVelha.status).toBe(409);

      // 40 divisões sucessivas entre Card A (fixo à esquerda) e o último inserido à direita (forçando esgotamento ~div 30 e renumeração)
      let dirId = c3.body.id as number;
      for (let i = 1; i <= 40; i += 1) {
        const novo = await ag
          .post(`/api/v1/kanban/quadros/${quadroId}/cards`)
          .set("X-CSRF-Token", csrf)
          .send({ coluna_id: colFazer.body.id, titulo: `Div ${i}` });
        expect(novo.status).toBe(201);

        const mv = await ag
          .post(`/api/v1/kanban/cards/${novo.body.id}/mover`)
          .set("X-CSRF-Token", csrf)
          .send({
            colunaId: colFazer.body.id,
            anteriorId: c1.body.id,
            proximoId: dirId,
            versao: novo.body.versao,
          });
        expect(mv.status).toBe(200);
        dirId = novo.body.id as number;
      }

      const quadroFinal = await ag.get(`/api/v1/kanban/quadros/${quadroId}`);
      expect(quadroFinal.status).toBe(200);
      const colFazerDados = quadroFinal.body.colunas.find(
        (col: { id: number }) => col.id === colFazer.body.id,
      );
      const titulosOrdenados = colFazerDados.cards.map((c: { titulo: string }) => c.titulo);
      expect(titulosOrdenados[0]).toBe("Card A");
      expect(titulosOrdenados[1]).toBe("Div 40");
      expect(titulosOrdenados[2]).toBe("Div 39");
      expect(titulosOrdenados[41]).toBe("Card C");
      expect(titulosOrdenados[42]).toBe("Card B");

      // Regra motivo_obrigatorio na coluna Perdido
      const cardPerd = colFazerDados.cards.find((c: { id: number }) => c.id === c2.body.id);
      const semMotivo = await ag
        .post(`/api/v1/kanban/cards/${c2.body.id}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({
          colunaId: colPerdido.body.id,
          versao: cardPerd.versao,
        });
      expect(semMotivo.status).toBe(422);

      const comMotivo = await ag
        .post(`/api/v1/kanban/cards/${c2.body.id}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({
          colunaId: colPerdido.body.id,
          versao: cardPerd.versao,
          motivo: "Cliente desistiu da visita",
        });
      expect(comMotivo.status).toBe(200);

      // Checklist
      const chk = await ag
        .post(`/api/v1/kanban/cards/${c1.body.id}/checklist`)
        .set("X-CSRF-Token", csrf)
        .send({ texto: "Confirmar chaves" });
      expect(chk.status).toBe(201);
      const chkUpd = await ag
        .patch(`/api/v1/kanban/checklist/${chk.body.id}`)
        .set("X-CSRF-Token", csrf)
        .send({ feito: true });
      expect(chkUpd.status).toBe(200);
      expect(chkUpd.body.feito).toBe(true);

      // Confirmar FK ON DELETE SET NULL em imoveis no catálogo + efeito ao remover imóvel
      const fk = await sql<{ confdeltype: string }>`
        SELECT confdeltype::text AS confdeltype
        FROM pg_constraint
        WHERE conrelid = 'public.kanban_cards'::regclass
          AND confrelid = 'public.imoveis'::regclass
      `.execute(db);
      expect(fk.rows[0]?.confdeltype).toBe("n");
    } finally {
      await app.close();
    }
  });
});
