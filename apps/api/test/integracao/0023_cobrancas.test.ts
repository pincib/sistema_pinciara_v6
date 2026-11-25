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

describe("4.2 — Geração mensal idempotente de cobranças, pro rata inclusivo, concorrência e rubricas", () => {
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

  it("gera cobrança idempotente sob concorrência, aplica pro rata dia 16 e fim inclusivo, e bloqueia rubrica após pagamento", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Cobrancas",
      email: "gestor@cobrancas.local",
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
        .send({ email: "gestor@cobrancas.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const resProp = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Dono Cobranca",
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
          logradouro: "Rua Cobrança",
          numero: "100",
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
          nome: "Inquilino Cobranca",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0002",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
        });
      const inqId = resInq.body.id as number;

      // Contrato 1 (ativo): 2026-04-16 a 2026-05-10 (pro rata tanto em abril quanto em maio!), R$ 2.000,00
      const resCt1 = await ag
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          inicio: "2026-04-16",
          fim: "2026-05-10",
          dia_vencimento: 20,
          aluguel_centavos: "200000",
          inquilinos: [{ pessoa_id: inqId, cota_pb: 10000 }],
        });
      const ct1Id = resCt1.body.id as number;
      await ag.post(`/api/v1/contratos/${ct1Id}/ativar`).set("X-CSRF-Token", csrf).send({});

      // Contrato 2 (pendente): NÃO deve gerar cobrança
      await ag
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          inicio: "2026-04-01",
          fim: "2027-03-31",
          dia_vencimento: 10,
          aluguel_centavos: "300000",
          inquilinos: [{ pessoa_id: inqId, cota_pb: 10000 }],
        });

      // Duas chamadas CONCORRENTES para 2026-04 devem produzir exatamente 1 cobrança sem erro
      const [g1, g2] = await Promise.all([
        ag
          .post("/api/v1/financeiro/competencias/2026-04/gerar-cobrancas")
          .set("X-CSRF-Token", csrf)
          .send({}),
        ag
          .post("/api/v1/financeiro/competencias/2026-04/gerar-cobrancas")
          .set("X-CSRF-Token", csrf)
          .send({}),
      ]);
      expect(g1.status).toBe(200);
      expect(g2.status).toBe(200);
      expect(g1.body.criadas + g2.body.criadas).toBe(1);

      // Reexecução idempotente -> criadas 0, existentes 1
      const g3 = await ag
        .post("/api/v1/financeiro/competencias/2026-04/gerar-cobrancas")
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(g3.status).toBe(200);
      expect(g3.body.criadas).toBe(0);
      expect(g3.body.existentes).toBe(1);

      // Abril tem 30 dias; 16..30 inclusivo = 15 dias -> 200000 * 15 / 30 = 100000 (R$ 1.000,00)
      const listaAbr = await ag.get("/api/v1/financeiro/cobrancas?competencia=2026-04");
      expect(listaAbr.status).toBe(200);
      expect(listaAbr.body.total).toBe(1);
      const cobAbr = listaAbr.body.dados[0];
      expect(cobAbr.pro_rata).toBe(true);
      expect(cobAbr.dias_vigencia).toBe(15);
      expect(cobAbr.dias_mes).toBe(30);
      expect(cobAbr.valor_nominal_centavos).toBe("100000");

      // Geração de maio: fim 2026-05-10 inclusivo = 10 dias de 31 -> round_half_up(200000 * 10 / 31) = 64516
      const gMai = await ag
        .post("/api/v1/financeiro/competencias/2026-05/gerar-cobrancas")
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(gMai.status).toBe(200);
      expect(gMai.body.criadas).toBe(1);
      const listaMai = await ag.get("/api/v1/financeiro/cobrancas?competencia=2026-05");
      expect(listaMai.body.dados[0].dias_vigencia).toBe(10);
      expect(listaMai.body.dados[0].valor_nominal_centavos).toBe("64516");

      // Adiciona rubrica de condomínio (R$ 500,00, repassável false) na cobrança de abril
      const cobId = cobAbr.id as number;
      const resRub = await ag
        .post(`/api/v1/financeiro/cobrancas/${cobId}/rubricas`)
        .set("X-CSRF-Token", csrf)
        .send({
          tipo: "condominio",
          descricao: "Condomínio abril",
          valor_centavos: "50000",
          repassavel: false,
        });
      expect(resRub.status).toBe(201);
      expect(resRub.body.valor_nominal_centavos).toBe("150000");

      const fichaCob = await ag.get(`/api/v1/financeiro/cobrancas/${cobId}`);
      expect(fichaCob.status).toBe(200);
      expect(fichaCob.body.itens).toHaveLength(2);

      // Rubrica só entra antes do pagamento
      await sql`UPDATE public.cobrancas SET status = 'paga' WHERE id = ${cobId}`.execute(db);
      const resRubPaga = await ag
        .post(`/api/v1/financeiro/cobrancas/${cobId}/rubricas`)
        .set("X-CSRF-Token", csrf)
        .send({
          tipo: "iptu",
          descricao: "IPTU tardio",
          valor_centavos: "10000",
          repassavel: false,
        });
      expect(resRubPaga.status).toBe(422);
    } finally {
      await app.close();
    }
  });
});
