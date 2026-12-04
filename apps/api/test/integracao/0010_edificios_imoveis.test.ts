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

describe("0010_edificios_imoveis — edifícios, imóveis, troca de tipo, histórico e vagas 0", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("recusa campos obrigatórios ausentes, guarda vagas 0 ocultando na ficha e mantém código antigo achável após troca de tipo", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Imóveis",
      email: "gestor@imoveis.local",
      senha: "SenhaGestor!2026",
    });

    const piso = await db
      .selectFrom("listas_sistema")
      .select("id")
      .where("lista", "=", "tipos_piso")
      .where("codigo", "=", "porcelanato")
      .executeTakeFirstOrThrow();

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
      const login = await agGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor@imoveis.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      // Cria proprietário base (necessário quando 0011 existir)
      const resProp = await agGestor.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Proprietário Base",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99988-7766",
        papel_principal: "proprietario",
      });
      expect(resProp.status).toBe(201);
      const proprietarioId = resProp.body.id as number;

      // 1. Edifício CRUD
      const resEdificio = await agGestor.post("/api/v1/edificios").set("X-CSRF-Token", csrf).send({
        nome: "Edifício Atlântico",
        endereco: "Av. Roberto Silveira, 120 - Icaraí",
        administradora: "Administra Rio",
      });
      expect(resEdificio.status).toBe(201);
      expect(resEdificio.body.codigo).toBe("ED0001");
      const edificioId = resEdificio.body.id as number;

      // 2. Recusa imóvel sem campos obrigatórios (número, CEP, local das chaves, cidade, estado)
      const resIncompleto = await agGestor
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Moreira César",
          pretensao: "locacao",
          finalidade: "residencial",
          locado: false,
          proprietarios: [{ pessoa_id: proprietarioId, cota_pb: 10000 }],
        });
      expect(resIncompleto.status).toBe(400);
      expect(Object.keys(resIncompleto.body.erro.campos)).toEqual(
        expect.arrayContaining(["numero", "cep", "local_chaves", "cidade", "estado"]),
      );

      // 3. Cria apartamento com vagas = 0 e piso porcelanato
      const resImovel = await agGestor
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          edificio_id: edificioId,
          logradouro: "Av. Roberto Silveira",
          numero: "120",
          complemento: "Apto 502",
          bairro: "Icaraí",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230-161",
          pretensao: "locacao",
          finalidade: "residencial",
          locado: false,
          local_chaves: "Portaria do edifício",
          detalhes: {
            metragem_m2: 95.5,
            quartos: 3,
            banheiros: 2,
            vagas_cobertas: 0,
            vagas_descobertas: 0,
            lazer: { piscina: true },
            caracteristicas: { area_util: "90", numero_matricula: "12.345" },
          },
          tipos_piso_ids: [piso.id],
          proprietarios: [{ pessoa_id: proprietarioId, cota_pb: 10000 }],
        });
      expect(resImovel.status).toBe(201);
      expect(resImovel.body.codigo).toBe("AP0001");
      expect(resImovel.body.cep).toBe("24230161");
      const imovelId = resImovel.body.id as number;

      // Vagas 0 estão guardadas no banco, mas ocultas na ficha GET /imoveis/:id
      const detBanco = await sql<{ vagas_cobertas: number; vagas_descobertas: number }>`
        SELECT vagas_cobertas, vagas_descobertas FROM public.imovel_detalhes WHERE imovel_id = ${imovelId}
      `.execute(db);
      expect(detBanco.rows[0]).toEqual({ vagas_cobertas: 0, vagas_descobertas: 0 });

      const resFicha = await agGestor.get(`/api/v1/imoveis/${imovelId}`);
      expect(resFicha.status).toBe(200);
      expect(resFicha.body.detalhes.vagas_cobertas).toBeUndefined();
      expect(resFicha.body.detalhes.vagas_descobertas).toBeUndefined();
      expect(resFicha.body.detalhes.lazer).toEqual({ piscina: true });
      expect(resFicha.body.detalhes.caracteristicas).toEqual({
        area_util: "90",
        numero_matricula: "12.345",
      });

      // 4. Troca de tipo apartamento -> cobertura gera novo código CO0001 e preserva AP0001 no histórico e busca
      const resTroca = await agGestor
        .patch(`/api/v1/imoveis/${imovelId}`)
        .set("X-CSRF-Token", csrf)
        .send({
          versao: resFicha.body.versao,
          tipo_imovel: "cobertura",
        });
      expect(resTroca.status).toBe(200);
      expect(resTroca.body.codigo).toBe("CO0001");

      const resHist = await agGestor.get(`/api/v1/imoveis/${imovelId}/historico-codigo`);
      expect(resHist.status).toBe(200);
      expect(resHist.body.dados.map((h: { codigo: string }) => h.codigo)).toEqual(["AP0001"]);

      const resBuscaAntigo = await agGestor.get("/api/v1/busca?q=AP0001");
      expect(resBuscaAntigo.status).toBe(200);
      expect(resBuscaAntigo.body.dados).toHaveLength(1);
      expect(resBuscaAntigo.body.dados[0].id).toBe(String(imovelId));

      // Não pode apagar edifício com imóvel vinculado -> 409 DEPENDENCIA
      const resDelEd = await agGestor
        .delete(`/api/v1/edificios/${edificioId}`)
        .set("X-CSRF-Token", csrf);
      expect(resDelEd.status).toBe(409);
      expect(resDelEd.body.erro.codigo).toBe("DEPENDENCIA");
    } finally {
      await app.close();
    }
  });
});
