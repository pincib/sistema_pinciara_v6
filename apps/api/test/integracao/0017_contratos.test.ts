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

describe("3.1 — Contratos, partes deferrable (= 10000), ativação e lixeira", () => {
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

  it("impõe CHECKs, exige partes=10000 e não-pendentes para ativar, suporta concorrência, busca e exportação", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Contratos",
      email: "gestor@contratos.local",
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
        .send({ email: "gestor@contratos.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const resProp = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Dono Contrato",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-1000",
        papel_principal: "proprietario",
      });
      expect(resProp.status).toBe(201);
      const propId = resProp.body.id as number;

      const resImovel = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Icaraí",
          numero: "150",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: propId, cota_pb: 10000 }],
        });
      expect(resImovel.status).toBe(201);
      const imovelId = resImovel.body.id as number;

      // Imóvel pendente não pode ter contrato
      const resImovelPend = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "casa",
          logradouro: "Rua Pendente",
          numero: "10",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          pendente: true,
          proprietarios: [{ pessoa_id: propId, cota_pb: 10000 }],
        });
      expect(resImovelPend.status).toBe(201);

      const listas = await ag.get("/api/v1/listas/portais_origem");
      const portalId = (listas.body.dados[0]?.id as number | undefined) ?? 1;

      const resInq1 = await ag
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "Inquilino Um",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-2001",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
        });
      expect(resInq1.status).toBe(201);
      const inq1Id = resInq1.body.id as number;

      const resInq2 = await ag
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "Inquilino Dois",
          cpf_cnpj: "11144477735",
          telefone: "(21) 99999-2002",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
        });
      expect(resInq2.status).toBe(201);
      const inq2Id = resInq2.body.id as number;

      // 1. CHECKs de banco diretos (datas inválidas, vencimento fora 1-31, ativo sem inquilino)
      await expect(
        sql`
          INSERT INTO public.contratos (
            codigo, imovel_id, status, inicio, fim, data_base, dia_vencimento, aluguel_centavos
          ) VALUES ('CT99901', ${imovelId}, 'pendente', '2026-06-01', '2026-05-01', '2026-06-01', 10, 200000)
        `.execute(db),
      ).rejects.toThrow(/chk_contratos_datas/);

      await expect(
        sql`
          INSERT INTO public.contratos (
            codigo, imovel_id, status, inicio, fim, data_base, dia_vencimento, aluguel_centavos
          ) VALUES ('CT99902', ${imovelId}, 'pendente', '2026-01-01', '2027-01-01', '2026-01-01', 32, 200000)
        `.execute(db),
      ).rejects.toThrow(/dia_vencimento/);

      await expect(
        sql`
          INSERT INTO public.contratos (
            codigo, imovel_id, status, inicio, fim, data_base, dia_vencimento, aluguel_centavos
          ) VALUES ('CT99903', ${imovelId}, 'ativo', '2026-01-01', '2027-01-01', '2026-01-01', 10, 200000)
        `.execute(db),
      ).rejects.toThrow(/CONTRATO_INQUILINOS_INVALIDOS/);

      // 2. Recusa criar contrato para imóvel pendente
      const resImPendContrato = await ag.post("/api/v1/contratos").set("X-CSRF-Token", csrf).send({
        imovel_id: resImovelPend.body.id,
        inicio: "2026-02-01",
        fim: "2027-01-31",
        dia_vencimento: 10,
        aluguel_centavos: "250000",
      });
      expect(resImPendContrato.status).toBe(422);

      // 3. Cria contrato válido -> nasce pendente e gera CT00001
      const resCriar = await ag.post("/api/v1/contratos").set("X-CSRF-Token", csrf).send({
        imovel_id: imovelId,
        tipo_locacao: "residencial",
        inicio: "2026-02-01",
        fim: "2027-01-31",
        dia_vencimento: 10,
        aluguel_centavos: "250000",
        taxa_adm_pb: 1000,
        indice_reajuste: "IGP-M",
      });
      expect(resCriar.status).toBe(201);
      expect(resCriar.body.status).toBe("pendente");
      expect(resCriar.body.codigo).toBe("CT00001");
      const contratoId = resCriar.body.id as number;

      // Recusa ativar sem inquilinos
      const resAtivarSemInq = await ag
        .post(`/api/v1/contratos/${contratoId}/ativar`)
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(resAtivarSemInq.status).toBe(422);

      // Recusa definir proprietário (sem papel inquilino) ou soma != 10000
      const resInqNaoInq = await ag
        .put(`/api/v1/contratos/${contratoId}/inquilinos`)
        .set("X-CSRF-Token", csrf)
        .send({ inquilinos: [{ pessoa_id: propId, cota_pb: 10000 }] });
      expect(resInqNaoInq.status).toBe(422);

      const resInqSomaErr = await ag
        .put(`/api/v1/contratos/${contratoId}/inquilinos`)
        .set("X-CSRF-Token", csrf)
        .send({
          inquilinos: [
            { pessoa_id: inq1Id, cota_pb: 5000 },
            { pessoa_id: inq2Id, cota_pb: 4000 },
          ],
        });
      expect(resInqSomaErr.status).toBe(422);

      // Define inquilinos somando 10000 e ativa contrato -> marca imóvel como locado
      const resInqOk = await ag
        .put(`/api/v1/contratos/${contratoId}/inquilinos`)
        .set("X-CSRF-Token", csrf)
        .send({
          inquilinos: [
            { pessoa_id: inq1Id, cota_pb: 6000 },
            { pessoa_id: inq2Id, cota_pb: 4000 },
          ],
        });
      expect(resInqOk.status).toBe(200);

      const resAtivar = await ag
        .post(`/api/v1/contratos/${contratoId}/ativar`)
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(resAtivar.status).toBe(200);
      expect(resAtivar.body.status).toBe("ativo");

      const imovelAtual = await ag.get(`/api/v1/imoveis/${imovelId}`);
      expect(imovelAtual.body.locado).toBe(true);

      // Busca por código e exportação CSV de contratos
      const buscaCod = await ag.get("/api/v1/cadastros/codigos/CT00001");
      expect(buscaCod.status).toBe(200);
      expect(buscaCod.body.dados[0]).toMatchObject({ entidade: "contrato", codigo: "CT00001" });

      const exportCsv = await ag.get("/api/v1/exportacoes/contratos?formato=csv");
      expect(exportCsv.status).toBe(200);
      expect(exportCsv.text).toContain("CT00001;ativo;2500,00");

      // Concorrência em PUT /inquilinos mantém soma exata = 10000
      const [c1, c2] = await Promise.all([
        ag
          .put(`/api/v1/contratos/${contratoId}/inquilinos`)
          .set("X-CSRF-Token", csrf)
          .send({
            inquilinos: [
              { pessoa_id: inq1Id, cota_pb: 7000 },
              { pessoa_id: inq2Id, cota_pb: 3000 },
            ],
          }),
        ag
          .put(`/api/v1/contratos/${contratoId}/inquilinos`)
          .set("X-CSRF-Token", csrf)
          .send({
            inquilinos: [
              { pessoa_id: inq1Id, cota_pb: 5000 },
              { pessoa_id: inq2Id, cota_pb: 5000 },
            ],
          }),
      ]);
      expect(c1.status).toBe(200);
      expect(c2.status).toBe(200);
      const fichaPos = await ag.get(`/api/v1/contratos/${contratoId}`);
      const somaFinal = (fichaPos.body.inquilinos as Array<{ cota_pb: number }>).reduce(
        (acc, x) => acc + x.cota_pb,
        0,
      );
      expect(somaFinal).toBe(10000);

      // Lixeira sem cobranças envia para lixeira e restaura
      const resDel = await ag.delete(`/api/v1/contratos/${contratoId}`).set("X-CSRF-Token", csrf);
      expect(resDel.status).toBe(204);

      const resRest = await ag
        .post(`/api/v1/lixeira/contrato/${contratoId}/restaurar`)
        .set("X-CSRF-Token", csrf);
      expect(resRest.status).toBe(200);
    } finally {
      await app.close();
    }
  });
});
