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
import { RELOGIO_TOKEN } from "../../src/shared-kernel/relogio.js";

function carregarEnvRaiz(): void {
  const caminhoEnv = resolve(process.cwd(), "../../.env");
  const caminhoEnvAtual = resolve(process.cwd(), ".env");
  const alvo = existsSync(caminhoEnv) ? caminhoEnv : caminhoEnvAtual;
  if (existsSync(alvo) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(alvo);
  }
}

carregarEnvRaiz();

describe("7.3 — Seguros: vigência CHECK, sinistros dentro da vigência, D-30 e vínculo de imóvel", () => {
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

  it("recusa contrato de outro imóvel, valida CHECK de vigência, bloqueia sinistro fora da vigência/cancelado e lista a-vencer D-30", async () => {
    const agoraFixo = new Date("2026-11-18T14:00:00.000Z");

    await criarPrimeiroGestor(db, {
      nome: "Gestor Seguro",
      email: "gestor@seguro.local",
      senha: "SenhaGestor!2026",
    });

    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(BANCO_KYSELY)
      .useValue(db)
      .overrideProvider(RELOGIO_TOKEN)
      .useValue({ agora: () => new Date(agoraFixo.getTime()) })
      .compile();

    const app = modulo.createNestApplication();
    configurarAplicacaoNest(app);
    await app.init();

    try {
      const srv = app.getHttpServer();
      const ag = request.agent(srv);
      const login = await ag
        .post("/api/v1/auth/login")
        .send({ email: "gestor@seguro.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const prop = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Prop Seguro",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0301",
        papel_principal: "proprietario",
      });
      const imov1 = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Seguro 1",
          numero: "10",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: prop.body.id, cota_pb: 10000 }],
        });
      const imov2 = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Seguro 2",
          numero: "20",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: prop.body.id, cota_pb: 10000 }],
        });
      const listas = await ag.get("/api/v1/listas/portais_origem");
      const portalId = listas.body.dados[0].id as number;
      const inq = await ag
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "Inquilino Seguro",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0302",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imov2.body.id, portal_origem_id: portalId },
        });

      const ctImov2 = await ag
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imov2.body.id,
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

      // 1. Contrato de outro imóvel recusado
      const errContrato = await ag.post("/api/v1/seguros").set("X-CSRF-Token", csrf).send({
        imovel_id: imov1.body.id,
        contrato_id: ctImov2.body.id,
        seguradora: "Porto Seguro",
        apolice: "AP-001",
        vigencia_inicio: "2026-01-01",
        vigencia_fim: "2026-12-08",
        cobertura_centavos: "30000000",
        premio_centavos: "45000",
      });
      expect(errContrato.status).toBe(422);

      // 2. Vigência invertida recusada + CHECK no banco
      const errVigencia = await ag.post("/api/v1/seguros").set("X-CSRF-Token", csrf).send({
        imovel_id: imov1.body.id,
        seguradora: "Porto Seguro",
        apolice: "AP-INV",
        vigencia_inicio: "2026-12-10",
        vigencia_fim: "2026-12-10",
        cobertura_centavos: "30000000",
        premio_centavos: "45000",
      });
      expect(errVigencia.status).toBe(400);

      await expect(
        sql`
          INSERT INTO public.seguros (
            codigo, imovel_id, seguradora, apolice, vigencia_inicio, vigencia_fim,
            cobertura_centavos, premio_centavos
          ) VALUES (
            'SE99999', ${imov1.body.id}, 'Teste', 'AP-SQL', '2026-12-10', '2026-11-01', 1000, 100
          )
        `.execute(db),
      ).rejects.toThrow();

      // 3. Criar apólice a vencer em 20 dias (2026-12-08) e outra longa (2027-06-01)
      const segVencendo = await ag.post("/api/v1/seguros").set("X-CSRF-Token", csrf).send({
        imovel_id: imov1.body.id,
        seguradora: "Porto Seguro",
        apolice: "AP-20D",
        vigencia_inicio: "2026-01-01",
        vigencia_fim: "2026-12-08",
        cobertura_centavos: "30000000",
        premio_centavos: "45000",
      });
      expect(segVencendo.status).toBe(201);
      expect(segVencendo.body.codigo).toMatch(/^SE\d+$/);

      const segLonga = await ag.post("/api/v1/seguros").set("X-CSRF-Token", csrf).send({
        imovel_id: imov2.body.id,
        contrato_id: ctImov2.body.id,
        seguradora: "Tokio Marine",
        apolice: "AP-LONGA",
        vigencia_inicio: "2026-06-01",
        vigencia_fim: "2027-06-01",
        cobertura_centavos: "50000000",
        premio_centavos: "72000",
      });
      expect(segLonga.status).toBe(201);

      const aVencer = await ag.get("/api/v1/seguros/a-vencer?dias=30");
      expect(aVencer.status).toBe(200);
      const idsAVencer = (aVencer.body.dados as Array<{ id: number }>).map((s) => s.id);
      expect(idsAVencer).toContain(segVencendo.body.id);
      expect(idsAVencer).not.toContain(segLonga.body.id);

      // 4. Sinistro fora da vigência recusado; dentro da vigência aceito
      const sinFora = await ag
        .post(`/api/v1/seguros/${segVencendo.body.id}/sinistros`)
        .set("X-CSRF-Token", csrf)
        .send({
          data_ocorrencia: "2026-12-15",
          descricao: "Curto circuito após término da vigência",
          valor_reclamado_centavos: "150000",
        });
      expect(sinFora.status).toBe(422);

      const sinDentro = await ag
        .post(`/api/v1/seguros/${segVencendo.body.id}/sinistros`)
        .set("X-CSRF-Token", csrf)
        .send({
          data_ocorrencia: "2026-11-15",
          descricao: "Infiltração elétrica na cozinha",
          valor_reclamado_centavos: "120000",
        });
      expect(sinDentro.status).toBe(201);
      expect(sinDentro.body.sinistros).toHaveLength(1);

      // 5. Renovar e cancelar; cancelado bloqueia sinistro
      const ren = await ag
        .post(`/api/v1/seguros/${segVencendo.body.id}/renovar`)
        .set("X-CSRF-Token", csrf)
        .send({
          vigencia_inicio: "2026-12-09",
          vigencia_fim: "2027-12-09",
          apolice: "AP-20D-R1",
        });
      expect(ren.status).toBe(200);
      expect(ren.body.apolice).toBe("AP-20D-R1");

      const canc = await ag
        .post(`/api/v1/seguros/${segLonga.body.id}/cancelar`)
        .set("X-CSRF-Token", csrf)
        .send({ motivo: "Substituição de seguradora" });
      expect(canc.status).toBe(200);
      expect(canc.body.estado).toBe("cancelado");

      const sinCanc = await ag
        .post(`/api/v1/seguros/${segLonga.body.id}/sinistros`)
        .set("X-CSRF-Token", csrf)
        .send({
          data_ocorrencia: "2026-11-18",
          descricao: "Dano em apólice cancelada",
          valor_reclamado_centavos: "50000",
        });
      expect(sinCanc.status).toBe(422);
    } finally {
      await app.close();
    }
  });
});
