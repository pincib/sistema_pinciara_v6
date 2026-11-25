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

describe("4.4 — Baixa com SELECT FOR UPDATE, PAGAMENTO_INSUFICIENTE, excedente (C2) e razão", () => {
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

  it("recusa valor abaixo do devido, garante exclusão mútua sob concorrência, registra excedente em crédito do contrato e grava no razão", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Baixas",
      email: "gestor@baixas.local",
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
        .send({ email: "gestor@baixas.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const resProp = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Proprietario Baixa",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0020",
        papel_principal: "proprietario",
      });
      const propId = resProp.body.id as number;

      const resImovel = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Baixa",
          numero: "123",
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
          nome: "Inquilino Baixa",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0021",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
        });
      const inqId = resInq.body.id as number;

      const resCt = await ag
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          inicio: "2026-04-01",
          fim: "2027-03-31",
          dia_vencimento: 10,
          aluguel_centavos: "100000",
          inquilinos: [{ pessoa_id: inqId, cota_pb: 10000 }],
        });
      const ctId = resCt.body.id as number;
      await ag.post(`/api/v1/contratos/${ctId}/ativar`).set("X-CSRF-Token", csrf).send({});

      await ag
        .post("/api/v1/financeiro/competencias/2026-04/gerar-cobrancas")
        .set("X-CSRF-Token", csrf)
        .send({});
      const lista = await ag.get("/api/v1/financeiro/cobrancas?competencia=2026-04");
      const cobrancaId = lista.body.dados[0].id as number;

      // 1. Tentativa abaixo do devido (10 dias atraso -> devido 102333, paga 100000 -> 422 PAGAMENTO_INSUFICIENTE)
      const insuf = await ag
        .post(`/api/v1/financeiro/cobrancas/${cobrancaId}/baixas`)
        .set("X-CSRF-Token", csrf)
        .send({
          dataPagamento: "2026-04-20",
          valorPagoCentavos: "100000",
          forma: "pix",
        });
      expect(insuf.status).toBe(422);
      expect(insuf.body.erro.detalhes?.subcodigo ?? insuf.body.erro.mensagem).toContain(
        "PAGAMENTO_INSUFICIENTE",
      );

      // Cobranca continua aberta
      const cobAntes = await ag.get(`/api/v1/financeiro/cobrancas/${cobrancaId}`);
      expect(cobAntes.body.status).toBe("aberta");

      // 2. Duas requisições CONCORRENTES com excedente (110000 > 102333 -> excedente 7667)
      const [b1, b2] = await Promise.all([
        ag
          .post(`/api/v1/financeiro/cobrancas/${cobrancaId}/baixas`)
          .set("X-CSRF-Token", csrf)
          .send({
            dataPagamento: "2026-04-20",
            valorPagoCentavos: "110000",
            forma: "pix",
          }),
        ag
          .post(`/api/v1/financeiro/cobrancas/${cobrancaId}/baixas`)
          .set("X-CSRF-Token", csrf)
          .send({
            dataPagamento: "2026-04-20",
            valorPagoCentavos: "110000",
            forma: "pix",
          }),
      ]);

      const statuses = [b1.status, b2.status].sort();
      expect(statuses).toEqual([201, 422]);
      const vencedora = b1.status === 201 ? b1 : b2;
      expect(vencedora.body).toMatchObject({
        cobranca_id: cobrancaId,
        multa_centavos: "2000",
        juros_centavos: "333",
        total_devido_centavos: "102333",
        valor_pago_centavos: "110000",
        excedente_centavos: "7667",
        status: "ativa",
      });

      const cobDepois = await ag.get(`/api/v1/financeiro/cobrancas/${cobrancaId}`);
      expect(cobDepois.body.status).toBe("paga");

      // Crédito do contrato criado para o excedente (C2)
      const credito = await sql<{ valor_centavos: bigint; status: string }>`
        SELECT valor_centavos, status FROM public.creditos_contrato WHERE contrato_id = ${ctId}
      `.execute(db);
      expect(credito.rows).toHaveLength(1);
      expect(credito.rows[0]?.valor_centavos).toBe(7667n);
      expect(credito.rows[0]?.status).toBe("disponivel");

      // Linha no razão gravada com recebimento_aluguel
      const razao = await sql<{
        seq: bigint;
        tipo: string;
        valor_centavos: bigint;
        saldo_acumulado_centavos: bigint;
        hash: string;
      }>`
        SELECT seq, tipo, valor_centavos, saldo_acumulado_centavos, hash
        FROM public.razao
        ORDER BY seq ASC
      `.execute(db);
      expect(razao.rows).toHaveLength(1);
      expect(razao.rows[0]?.seq).toBe(1n);
      expect(razao.rows[0]?.tipo).toBe("recebimento_aluguel");
      expect(razao.rows[0]?.valor_centavos).toBe(110000n);
      expect(razao.rows[0]?.saldo_acumulado_centavos).toBe(110000n);
      expect(razao.rows[0]?.hash).toMatch(/^[0-9a-f]{64}$/);
    } finally {
      await app.close();
    }
  });
});
