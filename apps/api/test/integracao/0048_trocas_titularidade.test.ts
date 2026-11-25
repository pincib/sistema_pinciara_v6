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

describe("7.5 — Trocas de titularidade (fluxo só para a frente e justificativa no indeferimento)", () => {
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

  it("impede regressão de concluída para pendente e exige justificativa >= 3 ao indeferir", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Troca",
      email: "gestor@troca.local",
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
        .send({ email: "gestor@troca.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const prop = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Prop Troca",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0501",
        papel_principal: "proprietario",
      });
      const imov = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Troca",
          numero: "500",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: prop.body.id, cota_pb: 10000 }],
        });
      const imovelId = imov.body.id as number;
      const listas = await ag.get("/api/v1/listas/portais_origem");
      const portalId = listas.body.dados[0].id as number;
      const inq = await ag
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "Inq Troca",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0502",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
        });
      const ct = await ag
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          tipo_locacao: "residencial",
          inicio: "2026-11-01",
          fim: "2027-10-31",
          aluguel_centavos: "200000",
          taxa_adm_pb: 1000,
          dia_vencimento: 10,
          indice_reajuste: "IPCA",
          multa_rescisao_meses: 3,
          inquilinos: [{ pessoa_id: inq.body.id, cota_pb: 10000 }],
        });
      const contratoId = ct.body.id as number;

      // 1. Criar troca de luz (pendente -> em_andamento -> concluida) e recusar voltar a pendente
      const t1 = await ag.post("/api/v1/trocas-titularidade").set("X-CSRF-Token", csrf).send({
        imovel_id: imovelId,
        contrato_id: contratoId,
        concessionaria: "luz",
        protocolo: "ENEL-12345",
      });
      expect(t1.status).toBe(201);
      expect(t1.body.estado).toBe("pendente");

      const st1 = await ag
        .patch(`/api/v1/trocas-titularidade/${t1.body.id}/status`)
        .set("X-CSRF-Token", csrf)
        .send({ estado: "em_andamento" });
      expect(st1.status).toBe(200);
      expect(st1.body.estado).toBe("em_andamento");

      const volta = await ag
        .patch(`/api/v1/trocas-titularidade/${t1.body.id}/status`)
        .set("X-CSRF-Token", csrf)
        .send({ estado: "pendente" });
      expect(volta.status).toBe(422);

      const concl = await ag
        .patch(`/api/v1/trocas-titularidade/${t1.body.id}/status`)
        .set("X-CSRF-Token", csrf)
        .send({ estado: "concluida" });
      expect(concl.status).toBe(200);
      expect(concl.body.estado).toBe("concluida");

      const regr = await ag
        .patch(`/api/v1/trocas-titularidade/${t1.body.id}/status`)
        .set("X-CSRF-Token", csrf)
        .send({ estado: "pendente" });
      expect(regr.status).toBe(422);

      // 2. Indeferida sem justificativa >= 3 recusada; com justificativa aceita
      const t2 = await ag.post("/api/v1/trocas-titularidade").set("X-CSRF-Token", csrf).send({
        imovel_id: imovelId,
        contrato_id: contratoId,
        concessionaria: "agua",
      });
      expect(t2.status).toBe(201);

      const indSem = await ag
        .patch(`/api/v1/trocas-titularidade/${t2.body.id}/status`)
        .set("X-CSRF-Token", csrf)
        .send({ estado: "indeferida" });
      expect(indSem.status).toBe(400);

      const indCom = await ag
        .patch(`/api/v1/trocas-titularidade/${t2.body.id}/status`)
        .set("X-CSRF-Token", csrf)
        .send({
          estado: "indeferida",
          justificativa: "Concessionária recusou por débito anterior do proprietário",
        });
      expect(indCom.status).toBe(200);
      expect(indCom.body.estado).toBe("indeferida");
    } finally {
      await app.close();
    }
  });
});
