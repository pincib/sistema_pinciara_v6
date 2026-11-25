import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";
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

const execFileAsync = promisify(execFile);

function carregarEnvRaiz(): void {
  const caminhoEnv = resolve(process.cwd(), "../../.env");
  const caminhoEnvAtual = resolve(process.cwd(), ".env");
  const alvo = existsSync(caminhoEnv) ? caminhoEnv : caminhoEnvAtual;
  if (existsSync(alvo) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(alvo);
  }
}

carregarEnvRaiz();

describe("4.6 — Razão com hash encadeado, imutabilidade SQL e verificação CLI", () => {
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

  it("bloqueia UPDATE/DELETE/TRUNCATE, verifica cadeia via API e detecta adulteração no CLI verificar:razao", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Razao",
      email: "gestor@razao.local",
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
        .send({ email: "gestor@razao.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const resProp = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Proprietario Razao",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0040",
        papel_principal: "proprietario",
      });
      const propId = resProp.body.id as number;

      const resImovel = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Razão",
          numero: "500",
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
          nome: "Inquilino Razao",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0041",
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
          aluguel_centavos: "150000",
          inquilinos: [{ pessoa_id: inqId, cota_pb: 10000 }],
        });
      const ctId = resCt.body.id as number;
      await ag.post(`/api/v1/contratos/${ctId}/ativar`).set("X-CSRF-Token", csrf).send({});

      await ag
        .post("/api/v1/financeiro/competencias/2026-04/gerar-cobrancas")
        .set("X-CSRF-Token", csrf)
        .send({});
      const listaCob = await ag.get("/api/v1/financeiro/cobrancas?competencia=2026-04");
      const cobId = listaCob.body.dados[0].id as number;

      // Baixa 1 -> Estorno -> Baixa 2 (150000 - 150000 + 150000 = 150000)
      const b1 = await ag
        .post(`/api/v1/financeiro/cobrancas/${cobId}/baixas`)
        .set("X-CSRF-Token", csrf)
        .send({ dataPagamento: "2026-04-10", valorPagoCentavos: "150000", forma: "pix" });
      expect(b1.status).toBe(201);

      const est = await ag
        .post(`/api/v1/financeiro/baixas/${b1.body.id}/estorno`)
        .set("X-CSRF-Token", csrf)
        .send({ motivo: "Correção forma pagamento" });
      expect(est.status).toBe(200);

      const b2 = await ag
        .post(`/api/v1/financeiro/cobrancas/${cobId}/baixas`)
        .set("X-CSRF-Token", csrf)
        .send({ dataPagamento: "2026-04-10", valorPagoCentavos: "150000", forma: "ted" });
      expect(b2.status).toBe(201);

      // GET /financeiro/razao lista entradas e saldo acumulado = soma
      const resRazao = await ag.get("/api/v1/financeiro/razao?competencia=2026-04");
      expect(resRazao.status).toBe(200);
      expect(resRazao.body.total).toBe(3);
      expect(resRazao.body.saldo_atual_centavos).toBe("150000");

      // GET /financeiro/razao/verificacao confirma integridade
      const verif = await ag.get("/api/v1/financeiro/razao/verificacao");
      expect(verif.status).toBe(200);
      expect(verif.body).toMatchObject({
        integra: true,
        total: 3,
        saldo_final_centavos: "150000",
      });

      // Triggers bloqueiam UPDATE, DELETE e TRUNCATE diretos no banco
      await expect(
        sql`UPDATE public.razao SET valor_centavos = 999999 WHERE seq = 1`.execute(db),
      ).rejects.toThrow(/REGRA_NEGOCIO/);

      await expect(sql`DELETE FROM public.razao WHERE seq = 1`.execute(db)).rejects.toThrow(
        /REGRA_NEGOCIO/,
      );

      await expect(sql`TRUNCATE TABLE public.razao`.execute(db)).rejects.toThrow(/REGRA_NEGOCIO/);

      // CLI verificar-razao passa com banco íntegro
      const raiz = resolve(process.cwd(), "../..");
      const cliOk = await execFileAsync(
        process.execPath,
        ["--import", "tsx", resolve(raiz, "tools/verificar-razao.ts")],
        {
          cwd: process.cwd(),
          env: { ...process.env, DATABASE_URL: obterUrlBancoTeste() },
        },
      );
      expect(cliOk.stdout).toContain("íntegra");

      // Simula adulteração direta e prova detecção tanto pela API quanto pelo CLI
      await sql`ALTER TABLE public.razao DISABLE TRIGGER trg_razao_nao_muda_row`.execute(db);
      try {
        await sql`UPDATE public.razao SET valor_centavos = 999 WHERE seq = 2`.execute(db);
      } finally {
        await sql`ALTER TABLE public.razao ENABLE TRIGGER trg_razao_nao_muda_row`.execute(db);
      }

      const verifFalha = await ag.get("/api/v1/financeiro/razao/verificacao");
      expect(verifFalha.status).toBe(200);
      expect(verifFalha.body.integra).toBe(false);
      expect(verifFalha.body.primeiroErroSeq).toBe("2");

      let codigoSaidaCli = 0;
      try {
        await execFileAsync(
          process.execPath,
          ["--import", "tsx", resolve(raiz, "tools/verificar-razao.ts")],
          {
            cwd: process.cwd(),
            env: { ...process.env, DATABASE_URL: obterUrlBancoTeste() },
          },
        );
      } catch (err: unknown) {
        codigoSaidaCli = (err as { code?: number }).code ?? 1;
      }
      expect(codigoSaidaCli).toBe(1);
    } finally {
      await app.close();
    }
  });
});
