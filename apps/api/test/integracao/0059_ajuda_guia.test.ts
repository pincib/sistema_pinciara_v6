import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { calcularAluguelProRataCompetencia } from "../../src/financeiro/cobrancas/pro-rata.js";
import { calcularEncargos } from "../../src/financeiro/encargos.js";
import { calcularDistribuicaoRepasse } from "../../src/financeiro/repasse/regra-base.js";
import { criarPrimeiroGestor } from "../../src/nucleo/usuarios/criar-gestor.js";
import { criarBanco, fecharPool, obterUrlBancoTeste } from "../../src/shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../src/shared-kernel/banco.module.js";
import { hashSenha } from "../../src/shared-kernel/senha.js";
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

describe("9.5 — Ajuda dentro do sistema (guia do contrato ao repasse, cálculo real, glossário e marcas)", () => {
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

  it("retorna guia com exemplo numérico igual às funções de domínio, glossário com 'regra a definir' e marca visto por usuário", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Ajuda",
      email: "gestor@ajuda.local",
      senha: "SenhaGestor!2026",
    });

    const hashOutro = await hashSenha("SenhaOutro!2026");
    await db
      .insertInto("usuarios")
      .values({
        nome: "Outro Ajuda",
        email: "outro@ajuda.local",
        telefone: null,
        perfil: "comercial",
        senha_hash: hashOutro,
        ativo: true,
        trocar_senha: false,
        cor_tema: null,
        deletado_em: null,
      })
      .execute();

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
      const anon = await request(srv).get("/api/v1/ajuda/guia");
      expect(anon.status).toBe(401);

      const ag1 = request.agent(srv);
      const ag2 = request.agent(srv);
      const lg1 = await ag1
        .post("/api/v1/auth/login")
        .send({ email: "gestor@ajuda.local", senha: "SenhaGestor!2026" });
      const csrf1 = lg1.body.csrf as string;
      await ag2
        .post("/api/v1/auth/login")
        .send({ email: "outro@ajuda.local", senha: "SenhaOutro!2026" });

      const res1 = await ag1.get("/api/v1/ajuda/guia");
      expect(res1.status).toBe(200);

      // Verifica glossário com todos os 13 termos e texto "regra a definir"
      const termosEsperados = [
        "caucao",
        "reajuste",
        "multa",
        "juros",
        "competencia",
        "baixa",
        "estorno",
        "repasse",
        "taxa_administracao",
        "conciliacao",
        "razao",
        "fechamento",
        "centavos",
      ];
      const mapaGlossario = new Map<string, { termo: string; titulo: string; definicao: string }>(
        (res1.body.glossario as { termo: string; titulo: string; definicao: string }[]).map((g) => [
          g.termo,
          g,
        ]),
      );
      for (const termo of termosEsperados) {
        expect(mapaGlossario.has(termo), `Termo ausente: ${termo}`).toBe(true);
      }
      expect(mapaGlossario.get("caucao")?.definicao.toLowerCase()).toContain("regra a definir");

      // Compara exemplo numérico do guia passo a passo com as funções reais de domínio
      const ex = res1.body.exemplo_numerico;
      const proRata = calcularAluguelProRataCompetencia({
        aluguelCentavos: BigInt(ex.entradas.aluguel_mensal_centavos),
        inicioContratoIso: ex.entradas.inicio_contrato,
        fimContratoIso: ex.entradas.fim_contrato,
        competencia: ex.entradas.competencia,
      });
      expect(proRata).not.toBeNull();
      expect(ex.cobranca.aluguel_pro_rata_centavos).toBe(proRata?.valorCentavos.toString());

      const valorNominal =
        (proRata?.valorCentavos ?? 0n) + BigInt(ex.entradas.condominio_nao_repassavel_centavos);
      expect(ex.cobranca.valor_nominal_centavos).toBe(valorNominal.toString());

      const encargos = calcularEncargos({
        valorNominalCentavos: valorNominal,
        vencimentoEfetivoIso: ex.entradas.vencimento,
        dataPagamentoIso: ex.entradas.data_pagamento,
      });
      expect(ex.baixa.dias_atraso).toBe(encargos.diasAtraso);
      expect(ex.baixa.multa_centavos).toBe(encargos.multaCentavos.toString());
      expect(ex.baixa.juros_centavos).toBe(encargos.jurosCentavos.toString());
      expect(ex.baixa.total_pago_centavos).toBe(encargos.totalDevidoCentavos.toString());

      const repasse = calcularDistribuicaoRepasse({
        itens: [
          { tipo: "aluguel", valor_centavos: proRata?.valorCentavos ?? 0n, repassavel: true },
          {
            tipo: "condominio",
            valor_centavos: BigInt(ex.entradas.condominio_nao_repassavel_centavos),
            repassavel: false,
          },
        ],
        multaCentavos: encargos.multaCentavos,
        jurosCentavos: encargos.jurosCentavos,
        taxaAdmPb: ex.entradas.taxa_adm_pb,
        proprietarios: ex.entradas.proprietarios,
      });
      expect(ex.repasse.base_total_centavos).toBe(repasse.baseTotalCentavos.toString());
      expect(ex.repasse.taxa_adm_total_centavos).toBe(repasse.taxaAdmTotalCentavos.toString());
      expect(ex.repasse.parcelas).toHaveLength(2);
      expect(ex.repasse.parcelas[0].base_centavos).toBe(
        repasse.parcelas[0]?.baseCentavos.toString(),
      );
      expect(ex.repasse.parcelas[0].taxa_adm_centavos).toBe(
        repasse.parcelas[0]?.taxaAdministracaoCentavos.toString(),
      );
      expect(BigInt(ex.repasse.parcelas[0].irrf_centavos)).toBeGreaterThan(0n);
      expect(ex.repasse.parcelas[1].irrf_centavos).toBe("0");

      // Marcar bloco como "já vi" isola por usuário
      const primeiroBloco = res1.body.blocos[0].bloco as string;
      expect(res1.body.blocos[0].visto).toBe(false);

      const marca = await ag1
        .put(`/api/v1/ajuda/marcas/${primeiroBloco}`)
        .set("X-CSRF-Token", csrf1);
      expect(marca.status).toBe(200);
      expect(marca.body.bloco).toBe(primeiroBloco);
      expect(marca.body.visto_em).toBeTruthy();

      const res1Depois = await ag1.get("/api/v1/ajuda/guia");
      expect(res1Depois.body.blocos[0].visto).toBe(true);

      const res2 = await ag2.get("/api/v1/ajuda/guia");
      expect(res2.status).toBe(200);
      expect(res2.body.blocos[0].visto).toBe(false);
    } finally {
      await app.close();
    }
  });
});
