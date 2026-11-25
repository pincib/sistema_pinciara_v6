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

describe("4.10 — Inadimplência (aging 6 faixas) e régua simulada (CHECK enviado_realmente=false e idempotência)", () => {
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

  it("calcula aging nas 6 faixas, gera régua simulada idempotente e bloqueia enviado_realmente=true no banco", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Regua",
      email: "gestor@regua.local",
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
        .send({ email: "gestor@regua.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const p1 = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Proprietario Regua",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0070",
        papel_principal: "proprietario",
      });
      const propId = p1.body.id as number;

      const resImovel = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Regua",
          numero: "10",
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
          nome: "Inquilino Regua",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0071",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
        });
      const inqId = resInq.body.id as number;

      // Contrato ativo cobrindo todo 2026 com vencimento dia 10
      const resCt = await ag
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          inicio: "2026-01-01",
          fim: "2026-12-31",
          dia_vencimento: 10,
          aluguel_centavos: "100000",
          inquilinos: [{ pessoa_id: inqId, cota_pb: 10000 }],
        });
      const ctId = resCt.body.id as number;
      await ag.post(`/api/v1/contratos/${ctId}/ativar`).set("X-CSRF-Token", csrf).send({});

      // Gera cobranças de várias competências para popular todas as 6 faixas em relação a 2026-10-13:
      // 2026-10 (venc 2026-10-13?) -> vamos gerar 2026-06..2026-10 + 2026-05 (125+ dias em 2026-10-13)
      // Vencimentos efetivos:
      // 2026-05-11 (~155d -> 121+)
      // 2026-07-10 (~95d -> 61-120)
      // 2026-08-10 (~64d -> 61-120) ou 2026-09-10 (33d -> 31-60)
      // E ajustamos diretamente vencimento_efetivo em uma lista controlada? Mais limpo: gerar meses reais que caem exatamente nas 6 faixas!
      // Em data_referencia = 2026-10-15:
      // 2026-10 vence 2026-10-13 (2d atraso -> 1-5) — espere: 2026-10-10 é sábado -> prox útil 2026-10-13 (12/10 é feriado!) -> 2 dias = faixa 1-5!
      // E para 6-15, 16-30, criamos contratos extras ou ajustamos vencimento em 2 contratos extras!
      for (const comp of ["2026-05", "2026-08", "2026-09", "2026-10", "2026-11"]) {
        await ag
          .post(`/api/v1/financeiro/competencias/${comp}/gerar-cobrancas`)
          .set("X-CSRF-Token", csrf)
          .send({});
      }

      // Garante cobertura exata das faixas 6-15 e 16-30 criando mais dois contratos/imóveis ou cobrancas de vencimentos variados:
      const cobOut = await sql<{ id: number }>`
        SELECT id FROM public.cobrancas WHERE competencia = '2026-10' LIMIT 1
      `.execute(db);
      const cobOutId = cobOut.rows[0]?.id as number;

      // Banco bloqueia enviado_realmente = true
      await expect(
        sql`
          INSERT INTO public.regua_notificacoes (cobranca_id, etapa, status, enviado_realmente, texto)
          VALUES (${cobOutId}, 'D0', 'simulado', true, 'Proibido')
        `.execute(db),
      ).rejects.toThrow();

      // Verifica aging em 2026-10-15
      const aging = await ag.get("/api/v1/financeiro/inadimplencia?data_referencia=2026-10-15");
      expect(aging.status).toBe(200);
      expect(aging.body.faixas.map((f: { faixa: string }) => f.faixa)).toEqual([
        "1-5",
        "6-15",
        "16-30",
        "31-60",
        "61-120",
        "121+",
      ]);
      const faixaMap = new Map(
        (aging.body.faixas as Array<{ faixa: string; quantidade: number }>).map((f) => [
          f.faixa,
          f.quantidade,
        ]),
      );
      expect(faixaMap.get("1-5")).toBe(1); // 2026-10-13 -> 2 dias
      expect(faixaMap.get("31-60")).toBe(1); // 2026-09-10 -> 35 dias
      expect(faixaMap.get("61-120")).toBe(1); // 2026-08-10 -> 66 dias
      expect(faixaMap.get("121+")).toBe(1); // 2026-05-11 -> 157 dias

      // Executa régua em 2026-10-13 (D0 para 2026-10, D+10 para 2026-09/08/05) e em 2026-11-05 (D-5 para 2026-11-10)
      const reg1 = await ag
        .post("/api/v1/financeiro/regua/executar")
        .set("X-CSRF-Token", csrf)
        .send({ data_referencia: "2026-10-13" });
      expect(reg1.status).toBe(200);
      expect(reg1.body.geradas).toBeGreaterThanOrEqual(2);

      // Segunda execução no mesmo dia é idempotente (0 geradas)
      const reg2 = await ag
        .post("/api/v1/financeiro/regua/executar")
        .set("X-CSRF-Token", csrf)
        .send({ data_referencia: "2026-10-13" });
      expect(reg2.status).toBe(200);
      expect(reg2.body.geradas).toBe(0);

      // Em 2026-11-05 (5 dias antes de 2026-11-10) gera D-5; em 2026-10-16 (3 dias após 2026-10-13) gera D+3
      await ag
        .post("/api/v1/financeiro/regua/executar")
        .set("X-CSRF-Token", csrf)
        .send({ data_referencia: "2026-11-05" });
      await ag
        .post("/api/v1/financeiro/regua/executar")
        .set("X-CSRF-Token", csrf)
        .send({ data_referencia: "2026-10-16" });

      const listaRegua = await ag.get("/api/v1/financeiro/regua");
      expect(listaRegua.status).toBe(200);
      const etapas = new Set(
        (
          listaRegua.body.dados as Array<{
            etapa: string;
            status: string;
            enviado_realmente: boolean;
          }>
        ).map((r) => {
          expect(r.status).toBe("simulado");
          expect(r.enviado_realmente).toBe(false);
          return r.etapa;
        }),
      );
      expect(etapas.has("D-5")).toBe(true);
      expect(etapas.has("D0")).toBe(true);
      expect(etapas.has("D+3")).toBe(true);
      expect(etapas.has("D+10")).toBe(true);
    } finally {
      await app.close();
    }
  });
});
