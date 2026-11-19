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

describe("9.3 — Quadro de placas em Negócios (5 colunas, faltas exatas, movimentos e vínculo imóvel)", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("retorna quadro com 5 colunas e faltas exatas, cria faltantes e move exigindo/soltando imóvel com histórico", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Quadro Placas",
      email: "gestor@placasneg.local",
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

      const lg = await ag
        .post("/api/v1/auth/login")
        .send({ email: "gestor@placasneg.local", senha: "SenhaGestor!2026" });
      const csrf = lg.body.csrf as string;

      // Proprietário + imóvel para testar regra de "utilizada"
      const prop = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Prop Placas Neg",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-1201",
        papel_principal: "proprietario",
      });
      const imov = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Gavião Peixoto",
          numero: "50",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: prop.body.id, cota_pb: 10000 }],
        });

      // Define mínimos e cria 1 placa em estoque
      await ag
        .put("/api/v1/placas/minimos")
        .set("X-CSRF-Token", csrf)
        .send({
          itens: [
            { material: "lona", altura_cm: 100, comprimento_cm: 100, quantidade_minima: 3 },
            { material: "adesivo", altura_cm: 60, comprimento_cm: 40, quantidade_minima: 2 },
          ],
        });

      const placa1 = await ag.post("/api/v1/placas").set("X-CSRF-Token", csrf).send({
        material: "lona",
        altura_cm: 100,
        comprimento_cm: 100,
        pretensao: "alugue",
        estado_inicial: "estoque",
      });
      expect(placa1.status).toBe(201);

      // Quadro inicial: 5 colunas + faltas exatas (2 lona + 2 adesivo = 4)
      const q1 = await ag.get("/api/v1/negocios/placas/quadro");
      expect(q1.status).toBe(200);
      expect(q1.body.colunas.minimo).toHaveLength(2);
      expect(q1.body.colunas.estoque).toHaveLength(1);
      expect(q1.body.colunas.a_fazer).toHaveLength(0);
      expect(q1.body.colunas.utilizadas).toHaveLength(0);
      expect(q1.body.colunas.manutencao).toHaveLength(0);
      expect(q1.body.contadores).toEqual({
        minimo: 2,
        faltas: 4,
        estoque: 1,
        a_fazer: 0,
        utilizadas: 0,
        manutencao: 0,
      });

      const faltaLona = q1.body.faltas.find((f: { material: string }) => f.material === "lona");
      const faltaAdesivo = q1.body.faltas.find(
        (f: { material: string }) => f.material === "adesivo",
      );
      expect(faltaLona.falta).toBe(2);
      expect(faltaAdesivo.falta).toBe(2);

      // Criar à fazer cobre as 4 faltas exatamente
      const criarFalt = await ag
        .post("/api/v1/placas/minimos/criar-faltantes")
        .set("X-CSRF-Token", csrf);
      expect(criarFalt.status).toBe(200);
      expect(criarFalt.body.total).toBe(4);

      const q2 = await ag.get("/api/v1/negocios/placas/quadro");
      expect(q2.body.colunas.a_fazer).toHaveLength(4);
      expect(q2.body.faltas).toHaveLength(0);
      expect(q2.body.contadores.faltas).toBe(0);

      // Alias POST /negocios/placas/:id/mover: utilizada exige imovelId
      const semImovel = await ag
        .post(`/api/v1/negocios/placas/${placa1.body.id}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({ paraEstado: "utilizada", versao: placa1.body.versao });
      expect(semImovel.status).toBe(400);

      const paraUtilizada = await ag
        .post(`/api/v1/negocios/placas/${placa1.body.id}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({
          paraEstado: "utilizada",
          imovelId: imov.body.id,
          versao: placa1.body.versao,
          data_instalacao: "2026-11-18",
        });
      expect(paraUtilizada.status).toBe(200);
      expect(paraUtilizada.body.estado).toBe("utilizada");
      expect(paraUtilizada.body.imovel_id).toBe(imov.body.id);

      // Versão antiga -> 409
      const versaoAntiga = await ag
        .post(`/api/v1/negocios/placas/${placa1.body.id}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({ paraEstado: "manutencao", versao: 1 });
      expect(versaoAntiga.status).toBe(409);

      // Sair de utilizada -> solta imóvel automaticamente e grava histórico
      const paraManutencao = await ag
        .post(`/api/v1/negocios/placas/${placa1.body.id}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({ paraEstado: "manutencao", versao: paraUtilizada.body.versao });
      expect(paraManutencao.status).toBe(200);
      expect(paraManutencao.body.estado).toBe("manutencao");
      expect(paraManutencao.body.imovel_id).toBeNull();

      const q3 = await ag.get("/api/v1/negocios/placas/quadro");
      expect(q3.body.colunas.utilizadas).toHaveLength(0);
      expect(q3.body.colunas.manutencao).toHaveLength(1);

      const movimentos = await ag.get(`/api/v1/placas/${placa1.body.id}/movimentos`);
      expect(movimentos.status).toBe(200);
      expect(movimentos.body.dados).toHaveLength(3);
    } finally {
      await app.close();
    }
  });
});
