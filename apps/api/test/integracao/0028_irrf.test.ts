import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { IrrfService } from "../../src/financeiro/irrf/irrf.service.js";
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

describe("4.8 — IRRF por vigência, tabela 2024-02-01 (P2), erro sem vigência e imutabilidade de histórico", () => {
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

  it("carrega vigência 2024-02-01, falha com IRRF_SEM_VIGENCIA antes dela, e nova vigência não altera cálculos antigos", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor IRRF",
      email: "gestor@irrf.local",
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
      const agGestor = request.agent(srv);
      const loginGestor = await agGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor@irrf.local", senha: "SenhaGestor!2026" });
      const csrfGestor = loginGestor.body.csrf as string;

      await agGestor
        .put("/api/v1/perfis/matriz")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          itens: [
            { perfil: "financeiro", modulo: "financeiro", acao: "gerenciar", permitido: true },
          ],
        });

      // Cria usuário financeiro para testar bloqueio de gestor no PUT
      const resFin = await agGestor.post("/api/v1/usuarios").set("X-CSRF-Token", csrfGestor).send({
        nome: "User Financeiro",
        email: "fin@irrf.local",
        perfil: "financeiro",
      });
      const agFin = request.agent(srv);
      const loginFin = await agFin
        .post("/api/v1/auth/login")
        .send({ email: "fin@irrf.local", senha: resFin.body.senhaTemporaria });
      const resTroca = await agFin
        .post("/api/v1/auth/trocar-senha")
        .set("X-CSRF-Token", loginFin.body.csrf)
        .send({
          senhaAtual: resFin.body.senhaTemporaria,
          senhaNova: "SenhaFin!2026Valid",
        });
      expect(resTroca.status).toBe(200);
      const sessaoFin = await agFin.get("/api/v1/auth/sessao");
      expect(sessaoFin.status).toBe(200);
      const csrfFin = sessaoFin.body.csrf as string;

      // GET lista 5 faixas da vigência inicial 2024-02-01 com aviso P2
      const listagem = await agFin.get("/api/v1/financeiro/irrf-faixas");
      expect(listagem.status).toBe(200);
      expect(listagem.body.aviso_validacao).toContain("a validar");
      expect(listagem.body.dados).toHaveLength(5);

      const irrfService = app.get(IrrfService);

      // Data anterior a 2024-02-01 -> erro explícito IRRF_SEM_VIGENCIA (nunca zera em silêncio)
      await expect(
        irrfService.calcularIrrf({
          baseCalculoCentavos: 300_000n,
          tipoPessoa: "PF",
          dataPagamentoIso: "2023-12-10",
        }),
      ).rejects.toThrow(/IRRF_SEM_VIGENCIA/);

      // Cálculo em 2026-04-10 pela tabela 2024-02-01:
      // R$ 2.000,00 -> isento (0n)
      const isento = await irrfService.calcularIrrf({
        baseCalculoCentavos: 200_000n,
        tipoPessoa: "PF",
        dataPagamentoIso: "2026-04-10",
      });
      expect(isento.irrfCentavos).toBe(0n);

      // R$ 3.000,00 -> faixa 15% (1500 pb), dedução R$ 381,44 (38144) -> 45000 - 38144 = 6856 (R$ 68,56)
      const faixa3 = await irrfService.calcularIrrf({
        baseCalculoCentavos: 300_000n,
        tipoPessoa: "PF",
        dataPagamentoIso: "2026-04-10",
      });
      expect(faixa3.irrfCentavos).toBe(6856n);

      // PJ é isenta
      const pj = await irrfService.calcularIrrf({
        baseCalculoCentavos: 500_000n,
        tipoPessoa: "PJ",
        dataPagamentoIso: "2026-04-10",
      });
      expect(pj.irrfCentavos).toBe(0n);

      const novasFaixas = [
        {
          limite_inferior_centavos: "0",
          limite_superior_centavos: "300000",
          aliquota_pb: 0,
          deducao_centavos: "0",
        },
        {
          limite_inferior_centavos: "300001",
          limite_superior_centavos: null,
          aliquota_pb: 2750,
          deducao_centavos: "50000",
        },
      ];

      // Não-gestor não cria vigência (403)
      const putFin = await agFin
        .put("/api/v1/financeiro/irrf-faixas")
        .set("X-CSRF-Token", csrfFin)
        .send({ vigencia_inicio: "2026-05-01", faixas: novasFaixas });
      expect(putFin.status).toBe(403);

      // Gestor não sobrescreve vigência existente (422)
      const putExistente = await agGestor
        .put("/api/v1/financeiro/irrf-faixas")
        .set("X-CSRF-Token", csrfGestor)
        .send({ vigencia_inicio: "2024-02-01", faixas: novasFaixas });
      expect(putExistente.status).toBe(422);

      // Gestor cadastra vigência nova 2026-05-01
      const putNova = await agGestor
        .put("/api/v1/financeiro/irrf-faixas")
        .set("X-CSRF-Token", csrfGestor)
        .send({ vigencia_inicio: "2026-05-01", faixas: novasFaixas });
      expect(putNova.status).toBe(200);

      // Pagamento antigo (2026-04-10) continua usando tabela 2024-02-01 -> 6856n
      const antigo = await irrfService.calcularIrrf({
        baseCalculoCentavos: 300_000n,
        tipoPessoa: "PF",
        dataPagamentoIso: "2026-04-10",
      });
      expect(antigo.irrfCentavos).toBe(6856n);

      // Pagamento após 2026-05-01 usa nova tabela (300000 isento -> 0n)
      const novo = await irrfService.calcularIrrf({
        baseCalculoCentavos: 300_000n,
        tipoPessoa: "PF",
        dataPagamentoIso: "2026-05-10",
      });
      expect(novo.irrfCentavos).toBe(0n);
    } finally {
      await app.close();
    }
  });
});
