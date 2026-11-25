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
import { semearIrrfTeste } from "../helpers/irrf-fixture.js";

function carregarEnvRaiz(): void {
  const caminhoEnv = resolve(process.cwd(), "../../.env");
  const caminhoEnvAtual = resolve(process.cwd(), ".env");
  const alvo = existsSync(caminhoEnv) ? caminhoEnv : caminhoEnvAtual;
  if (existsSync(alvo) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(alvo);
  }
}

carregarEnvRaiz();

describe("4.7 — Repasses, triggers de banco, rateio PF/PJ com IRRF, fluxo e bloqueio de estorno (C4)", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
    await sql`UPDATE public.modulos_ativos SET ativo = true, ativado_em = now(), desativado_em = NULL`.execute(
      db,
    );
    await semearIrrfTeste(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("gera repasses na baixa excluindo não-repassáveis/excedente, impõe trigger e bloqueia estorno após transferência", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Repasse",
      email: "gestor@repasse.local",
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
        .send({ email: "gestor@repasse.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      // Proprietário 1 PF (50%) e Proprietário 2 PJ (50% - CNPJ válido)
      const p1 = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Proprietario PF",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0050",
        papel_principal: "proprietario",
      });
      const p2 = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PJ",
        nome: "Holding Imoveis Ltda",
        cpf_cnpj: "11222333000181",
        telefone: "(21) 99999-0051",
        papel_principal: "proprietario",
      });
      const prop1Id = p1.body.id as number;
      const prop2Id = p2.body.id as number;

      const resImovel = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Repasse",
          numero: "700",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [
            { pessoa_id: prop1Id, cota_pb: 5000 },
            { pessoa_id: prop2Id, cota_pb: 5000 },
          ],
        });
      const imovelId = resImovel.body.id as number;

      const listas = await ag.get("/api/v1/listas/portais_origem");
      const portalId = (listas.body.dados[0]?.id as number | undefined) ?? 1;

      const resInq = await ag
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "Inquilino Repasse",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0052",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
        });
      const inqId = resInq.body.id as number;

      // Aluguel R$ 6.000,00 (600000) com taxa 10% (1000 pb) -> por proprietário: base 300000, taxa 30000, bruto repasse 270000
      const resCt = await ag
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          inicio: "2026-04-01",
          fim: "2027-03-31",
          dia_vencimento: 10,
          aluguel_centavos: "600000",
          taxa_adm_pb: 1000,
          inquilinos: [{ pessoa_id: inqId, cota_pb: 10000 }],
        });
      const ctId = resCt.body.id as number;
      await ag.post(`/api/v1/contratos/${ctId}/ativar`).set("X-CSRF-Token", csrf).send({});

      // Competência 2026-04 e 2026-05
      await ag
        .post("/api/v1/financeiro/competencias/2026-04/gerar-cobrancas")
        .set("X-CSRF-Token", csrf)
        .send({});
      await ag
        .post("/api/v1/financeiro/competencias/2026-05/gerar-cobrancas")
        .set("X-CSRF-Token", csrf)
        .send({});

      const listaAbr = await ag.get("/api/v1/financeiro/cobrancas?competencia=2026-04");
      const cobAbrId = listaAbr.body.dados[0].id as number;
      const listaMai = await ag.get("/api/v1/financeiro/cobrancas?competencia=2026-05");
      const cobMaiId = listaMai.body.dados[0].id as number;

      // Adiciona condomínio não-repassável de R$ 500,00 (50000) na cobrança de abril
      await ag
        .post(`/api/v1/financeiro/cobrancas/${cobAbrId}/rubricas`)
        .set("X-CSRF-Token", csrf)
        .send({
          tipo: "condominio",
          descricao: "Condomínio Abril",
          valor_centavos: "50000",
          repassavel: false,
        });

      // Baixa com excedente (650000 devido -> paga 680000 -> excedente 30000 NÃO entra no repasse!)
      const baixaAbr = await ag
        .post(`/api/v1/financeiro/cobrancas/${cobAbrId}/baixas`)
        .set("X-CSRF-Token", csrf)
        .send({ dataPagamento: "2026-04-10", valorPagoCentavos: "680000", forma: "pix" });
      expect(baixaAbr.status).toBe(201);

      // Trigger no banco recusa repasse para cobrança NÃO paga (cobMaiId ainda aberta)
      await expect(
        sql`
          INSERT INTO public.repasses (
            cobranca_id, baixa_id, proprietario_pessoa_id, cota_pb,
            base_centavos, taxa_administracao_centavos, irrf_centavos, valor_liquido_centavos, previsto_para
          ) VALUES (
            ${cobMaiId}, ${baixaAbr.body.id}, ${prop1Id}, 10000,
            100000, 10000, 0, 90000, '2026-05-15'
          )
        `.execute(db),
      ).rejects.toThrow(/REGRA_NEGOCIO/);

      // Trigger / UNIQUE no banco recusa segundo repasse para mesmo par (cobranca_id, proprietario_pessoa_id)
      await expect(
        sql`
          INSERT INTO public.repasses (
            cobranca_id, baixa_id, proprietario_pessoa_id, cota_pb,
            base_centavos, taxa_administracao_centavos, irrf_centavos, valor_liquido_centavos, previsto_para
          ) VALUES (
            ${cobAbrId}, ${baixaAbr.body.id}, ${prop1Id}, 5000,
            100000, 10000, 0, 90000, '2026-04-17'
          )
        `.execute(db),
      ).rejects.toThrow();

      // Lista repasses gerados para cobAbrId
      const listRep = await ag.get(`/api/v1/financeiro/repasses?competencia=2026-04`);
      expect(listRep.status).toBe(200);
      expect(listRep.body.dados).toHaveLength(2);

      // Verifica invariantes ao centavo: soma base = 600000, soma taxa = 60000, soma liquido + irrf + taxa = base
      const reps = listRep.body.dados as Array<{
        id: number;
        proprietario_pessoa_id: number;
        base_centavos: string;
        taxa_administracao_centavos: string;
        irrf_centavos: string;
        valor_liquido_centavos: string;
        previsto_para: string;
        status: string;
      }>;
      const repPf = reps.find((r) => r.proprietario_pessoa_id === prop1Id);
      const repPj = reps.find((r) => r.proprietario_pessoa_id === prop2Id);
      expect(repPf).toBeDefined();
      expect(repPj).toBeDefined();

      // Base tributável por dono = 300000 - 30000 = 270000 (R$ 2.700,00)
      // PF: faixa 7,5% -> 270000 * 750 / 10000 - 16944 = 20250 - 16944 = 3306; PJ: 0
      expect(repPf?.irrf_centavos).toBe("3306");
      expect(repPf?.valor_liquido_centavos).toBe("266694");
      expect(repPj?.irrf_centavos).toBe("0");
      expect(repPj?.valor_liquido_centavos).toBe("270000");

      // 5 dias úteis após 2026-04-10 (sexta) = 2026-04-17 (sexta)
      expect(repPf?.previsto_para).toBe("2026-04-17");

      // Soma exata
      const totalBase = reps.reduce((s, r) => s + BigInt(r.base_centavos), 0n);
      const totalTaxa = reps.reduce((s, r) => s + BigInt(r.taxa_administracao_centavos), 0n);
      const totalIrrf = reps.reduce((s, r) => s + BigInt(r.irrf_centavos), 0n);
      const totalLiq = reps.reduce((s, r) => s + BigInt(r.valor_liquido_centavos), 0n);
      expect(totalBase).toBe(600_000n);
      expect(totalTaxa).toBe(60_000n);
      expect(totalLiq + totalIrrf + totalTaxa).toBe(totalBase);

      // Não pode pular de previsto direto para transferido (422)
      const transfDireto = await ag
        .post(`/api/v1/financeiro/repasses/${repPf?.id}/transferir`)
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(transfDireto.status).toBe(422);

      // Fluxo previsto -> autorizado -> transferido
      const aut = await ag
        .post(`/api/v1/financeiro/repasses/${repPf?.id}/autorizar`)
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(aut.status).toBe(200);
      expect(aut.body.status).toBe("autorizado");

      const transf = await ag
        .post(`/api/v1/financeiro/repasses/${repPf?.id}/transferir`)
        .set("X-CSRF-Token", csrf)
        .send({ data_transferencia: "2026-04-17" });
      expect(transf.status).toBe(200);
      expect(transf.body.status).toBe("transferido");

      // C4: Estorno da baixa após repasse transferido deve ser recusado com mensagem clara
      const estornoBloqueado = await ag
        .post(`/api/v1/financeiro/baixas/${baixaAbr.body.id}/estorno`)
        .set("X-CSRF-Token", csrf)
        .send({ motivo: "Tentativa após transferência" });
      expect(estornoBloqueado.status).toBe(422);
      expect(estornoBloqueado.body.erro.mensagem).toContain("transferido");
    } finally {
      await app.close();
    }
  });
});
