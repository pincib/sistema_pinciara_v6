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

describe("4.9 — Despesas (imóvel obrigatório, duplicidade, recobrança, razão e recorrência preservando dia)", () => {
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

  it("exige imóvel, alerta duplicidade, lança recobrança na cobrança, grava despesa_imovel no razão e preserva dia nas recorrentes", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Despesas",
      email: "gestor@despesas.local",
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
        .send({ email: "gestor@despesas.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const p1 = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Proprietario Despesa",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0060",
        papel_principal: "proprietario",
      });
      const propId = p1.body.id as number;

      const resImovel = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Despesa",
          numero: "42",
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
          nome: "Inquilino Despesa",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0061",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
        });
      const inqId = resInq.body.id as number;

      const resCt = await ag
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          inicio: "2026-01-01",
          fim: "2026-12-31",
          dia_vencimento: 10,
          aluguel_centavos: "200000",
          inquilinos: [{ pessoa_id: inqId, cota_pb: 10000 }],
        });
      const ctId = resCt.body.id as number;
      await ag.post(`/api/v1/contratos/${ctId}/ativar`).set("X-CSRF-Token", csrf).send({});

      // 1. Sem imóvel -> 400
      const semImovel = await ag
        .post("/api/v1/financeiro/despesas")
        .set("X-CSRF-Token", csrf)
        .send({
          categoria: "agua",
          descricao: "Conta Água",
          valor_centavos: "12000",
          vencimento: "2026-04-15",
          favorecido: "Águas de Niterói",
        });
      expect(semImovel.status).toBe(400);

      // 2. Despesa recobrada antes da geração da cobrança de 2026-04
      const despRecAntes = await ag
        .post("/api/v1/financeiro/despesas")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          contrato_id: ctId,
          categoria: "agua",
          descricao: "Água Abril",
          valor_centavos: "15000",
          vencimento: "2026-04-08",
          favorecido: "Águas de Niterói",
          recobrar: true,
        });
      expect(despRecAntes.status).toBe(201);
      expect(despRecAntes.body.aviso).toBeNull();

      // Duplicada -> gera aviso possivel_duplicada e NÃO bloqueia (201)
      const dup = await ag.post("/api/v1/financeiro/despesas").set("X-CSRF-Token", csrf).send({
        imovel_id: imovelId,
        contrato_id: ctId,
        categoria: "agua",
        descricao: "Água Abril 2a via",
        valor_centavos: "15000",
        vencimento: "2026-04-12",
        favorecido: "Águas de Niterói",
        recobrar: false,
      });
      expect(dup.status).toBe(201);
      expect(dup.body.aviso).toBe("possivel_duplicada");

      // Gera cobrança de 2026-04 -> deve incluir recobrança da despesa (200000 + 15000 = 215000)
      await ag
        .post("/api/v1/financeiro/competencias/2026-04/gerar-cobrancas")
        .set("X-CSRF-Token", csrf)
        .send({});
      const listaAbr = await ag.get("/api/v1/financeiro/cobrancas?competencia=2026-04");
      const cobAbrId = listaAbr.body.dados[0].id as number;
      const cobAbrDetalhe = await ag.get(`/api/v1/financeiro/cobrancas/${cobAbrId}`);
      expect(cobAbrDetalhe.body.valor_nominal_centavos).toBe("215000");
      expect(
        cobAbrDetalhe.body.itens.some(
          (i: { recobrado_de_despesa_id: number | null }) =>
            i.recobrado_de_despesa_id === despRecAntes.body.id,
        ),
      ).toBe(true);

      // 3. Despesa recobrada DEPOIS da geração entra imediatamente na cobrança aberta -> 215000 + 8000 = 223000
      const despRecDepois = await ag
        .post("/api/v1/financeiro/despesas")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          contrato_id: ctId,
          categoria: "energia",
          descricao: "Luz Área Comum",
          valor_centavos: "8000",
          vencimento: "2026-04-20",
          favorecido: "Enel RJ",
          recobrar: true,
        });
      expect(despRecDepois.status).toBe(201);

      const cobAtualizada = await ag.get(`/api/v1/financeiro/cobrancas/${cobAbrId}`);
      expect(cobAtualizada.body.valor_nominal_centavos).toBe("223000");

      // Cancelar despRecDepois remove rubrica da cobrança aberta -> volta para 215000
      const cancelDup = await ag
        .post(`/api/v1/financeiro/despesas/${despRecDepois.body.id}/cancelar`)
        .set("X-CSRF-Token", csrf)
        .send({ motivo: "Lançada no imóvel errado" });
      expect(cancelDup.status).toBe(200);
      expect(cancelDup.body.status).toBe("cancelada");

      const cobAposCancel = await ag.get(`/api/v1/financeiro/cobrancas/${cobAbrId}`);
      expect(cobAposCancel.body.valor_nominal_centavos).toBe("215000");

      // 4. Pagar despesa -> status paga e lança despesa_imovel negativa no razão
      const pagar = await ag
        .post(`/api/v1/financeiro/despesas/${despRecAntes.body.id}/pagar`)
        .set("X-CSRF-Token", csrf)
        .send({ data_pagamento: "2026-04-08" });
      expect(pagar.status).toBe(200);
      expect(pagar.body.status).toBe("paga");

      const razao = await ag.get("/api/v1/financeiro/razao?tipo=despesa_imovel");
      expect(razao.body.total).toBe(1);
      expect(razao.body.dados[0].valor_centavos).toBe("-15000");

      // Despesa paga não pode ser cancelada (422)
      const cancelPaga = await ag
        .post(`/api/v1/financeiro/despesas/${despRecAntes.body.id}/cancelar`)
        .set("X-CSRF-Token", csrf)
        .send({ motivo: "Tentativa pós pagamento" });
      expect(cancelPaga.status).toBe(422);

      // 5. Despesas recorrentes dia 31 preservando dia (jan 31 -> fev 28 -> mar 31)
      const rec = await ag
        .post("/api/v1/financeiro/despesas/recorrentes")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          categoria: "taxa",
          descricao: "Taxa Mensal",
          valor_centavos: "5000",
          favorecido: "Administradora",
          competencia_inicio: "2026-01",
          dia_vencimento: 31,
          quantidade_meses: 3,
        });
      expect(rec.status).toBe(201);
      expect(rec.body.geradas.map((d: { vencimento: string }) => d.vencimento)).toEqual([
        "2026-01-31",
        "2026-02-28",
        "2026-03-31",
      ]);
    } finally {
      await app.close();
    }
  });
});
