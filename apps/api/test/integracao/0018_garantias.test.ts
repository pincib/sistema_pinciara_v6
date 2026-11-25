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

describe("3.2 — Garantias do contrato (fiador, caução P11, sem_garantia pendente e pendências)", () => {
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

  it("valida papel fiador, coloca sem_garantia como pendente, exibe pendências, aplica P11 na caução e bloqueia remoção de fiador", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Garantias",
      email: "gestor@garantias.local",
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
        .send({ email: "gestor@garantias.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const resProp = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Dono Garantia",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0001",
        papel_principal: "proprietario",
      });
      const propId = resProp.body.id as number;

      const resImovel = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Garantia",
          numero: "20",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: propId, cota_pb: 10000 }],
        });
      const imovelId = resImovel.body.id as number;

      const listas = await ag.get("/api/v1/listas/portais_origem");
      const portalId = (listas.body.dados[0]?.id as number | undefined) ?? 1;

      const resInq = await ag
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "Inquilino Garantia",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0002",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
        });
      const inqId = resInq.body.id as number;

      const resFiador = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Fiador Real",
        cpf_cnpj: "11144477735",
        telefone: "(21) 99999-0003",
        papel_principal: "fiador",
      });
      const fiadorId = resFiador.body.id as number;

      const resContrato = await ag
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          inicio: "2026-03-01",
          fim: "2027-02-28",
          dia_vencimento: 5,
          aluguel_centavos: "300000",
          inquilinos: [{ pessoa_id: inqId, cota_pb: 10000 }],
        });
      expect(resContrato.status).toBe(201);
      const contratoId = resContrato.body.id as number;

      // DB CHECKs
      await expect(
        sql`
          INSERT INTO public.garantias (contrato_id, tipo, status, fiador_pessoa_id)
          VALUES (${contratoId}, 'fiador', 'ativa', NULL)
        `.execute(db),
      ).rejects.toThrow(/chk_garantias_fiador/);

      await expect(
        sql`
          INSERT INTO public.garantias (contrato_id, tipo, status, valor_centavos)
          VALUES (${contratoId}, 'caucao', 'ativa', -100)
        `.execute(db),
      ).rejects.toThrow(/chk_garantias_valor/);

      // Contrato sem garantia aparece em /garantias/pendencias
      const resPend1 = await ag.get("/api/v1/garantias/pendencias");
      expect(resPend1.status).toBe(200);
      expect(resPend1.body.total).toBe(1);
      expect(resPend1.body.dados[0].contrato_id).toBe(contratoId);

      // sem_garantia nasce pendente mesmo se pedir ativa
      const resSemGar = await ag
        .post(`/api/v1/contratos/${contratoId}/garantias`)
        .set("X-CSRF-Token", csrf)
        .send({ tipo: "sem_garantia", status: "ativa" });
      expect(resSemGar.status).toBe(201);
      expect(resSemGar.body.status).toBe("pendente");
      const garantiaId = resSemGar.body.id as number;

      // Tentar vincular pessoa sem papel fiador recusa 422
      const resFiadorErr = await ag
        .post(`/api/v1/contratos/${contratoId}/garantias`)
        .set("X-CSRF-Token", csrf)
        .send({ tipo: "fiador", fiador_pessoa_id: propId });
      expect(resFiadorErr.status).toBe(422);

      // Completa garantia existente via PATCH -> vira fiador ativa e sai das pendências
      const resPatchOk = await ag
        .patch(`/api/v1/garantias/${garantiaId}`)
        .set("X-CSRF-Token", csrf)
        .send({
          versao: 1,
          tipo: "fiador",
          fiador_pessoa_id: fiadorId,
          status: "ativa",
        });
      expect(resPatchOk.status).toBe(200);
      expect(resPatchOk.body.status).toBe("ativa");
      expect(resPatchOk.body.versao).toBe(2);

      // Conflito de versão ao tentar editar com versao 1 -> 409
      const resConflito = await ag
        .patch(`/api/v1/garantias/${garantiaId}`)
        .set("X-CSRF-Token", csrf)
        .send({ versao: 1, observacoes: "stale" });
      expect(resConflito.status).toBe(409);

      const resPendApos = await ag.get("/api/v1/garantias/pendencias");
      expect(resPendApos.status).toBe(200);
      expect(resPendApos.body.total).toBe(0);

      // Fiador vinculado não pode ser removido para lixeira (DEPENDENCIA)
      const resDelFiador = await ag.delete(`/api/v1/pessoas/${fiadorId}`).set("X-CSRF-Token", csrf);
      expect(resDelFiador.status).toBe(409);
      expect(resDelFiador.body.erro.codigo).toBe("DEPENDENCIA");

      // Caução retorna centavos string + aviso P11 "regra a definir"
      const resCaucao = await ag
        .post(`/api/v1/contratos/${contratoId}/garantias`)
        .set("X-CSRF-Token", csrf)
        .send({
          tipo: "caucao",
          valor_centavos: "900000",
          status: "ativa",
        });
      expect(resCaucao.status).toBe(201);
      expect(resCaucao.body.valor_centavos).toBe("900000");
      expect(resCaucao.body.aviso_regra).toBe("regra a definir");
    } finally {
      await app.close();
    }
  });
});
