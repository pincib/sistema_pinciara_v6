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

describe("4.12 — Grade mensal derivada das cobranças e marcação PROP/NT/DAP somente sem cobrança", () => {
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

  it("deriva células diretamente das cobranças (PG/aberto/atrasado) e só permite PROP/NT/DAP onde não há cobrança", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Grade",
      email: "gestor@grade.local",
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
        .send({ email: "gestor@grade.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const p1 = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Proprietario Grade",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0090",
        papel_principal: "proprietario",
      });
      const propId = p1.body.id as number;

      const resImovel = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Grade",
          numero: "12",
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
          nome: "Inquilino Grade",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0091",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
        });
      const inqId = resInq.body.id as number;

      // Contrato inicia em abril/2026 -> jan..mar não vigentes (NT)
      const resCt = await ag
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          inicio: "2026-04-01",
          fim: "2026-12-31",
          dia_vencimento: 10,
          aluguel_centavos: "120000",
          inquilinos: [{ pessoa_id: inqId, cota_pb: 10000 }],
        });
      const ctId = resCt.body.id as number;
      await ag.post(`/api/v1/contratos/${ctId}/ativar`).set("X-CSRF-Token", csrf).send({});

      // Gera cobranças de abril (paga -> PG), maio (vencida -> atrasado) e dezembro (futura -> aberto)
      for (const comp of ["2026-04", "2026-05", "2026-12"]) {
        await ag
          .post(`/api/v1/financeiro/competencias/${comp}/gerar-cobrancas`)
          .set("X-CSRF-Token", csrf)
          .send({});
      }

      const listaAbr = await ag.get("/api/v1/financeiro/cobrancas?competencia=2026-04");
      const cobAbrId = listaAbr.body.dados[0].id as number;
      await ag
        .post(`/api/v1/financeiro/cobrancas/${cobAbrId}/baixas`)
        .set("X-CSRF-Token", csrf)
        .send({ dataPagamento: "2026-04-10", valorPagoCentavos: "120000", forma: "pix" });

      // Marca PROP em 2026-06 (sem cobrança) e recusa em 2026-04 (tem cobrança)
      const marcarJun = await ag
        .put("/api/v1/financeiro/grade/marcas")
        .set("X-CSRF-Token", csrf)
        .send({ contrato_id: ctId, competencia: "2026-06", marca: "PROP" });
      expect(marcarJun.status).toBe(200);

      const marcarAbrProibido = await ag
        .put("/api/v1/financeiro/grade/marcas")
        .set("X-CSRF-Token", csrf)
        .send({ contrato_id: ctId, competencia: "2026-04", marca: "DAP" });
      expect(marcarAbrProibido.status).toBe(422);

      // Marca DAP em 2026-07 ANTES da cobrança, e depois gera cobrança de 2026-07 -> grade deve refletir cobrança, não marca!
      await ag
        .put("/api/v1/financeiro/grade/marcas")
        .set("X-CSRF-Token", csrf)
        .send({ contrato_id: ctId, competencia: "2026-07", marca: "DAP" });
      await ag
        .post("/api/v1/financeiro/competencias/2026-07/gerar-cobrancas")
        .set("X-CSRF-Token", csrf)
        .send({});

      const grade = await ag.get("/api/v1/financeiro/grade?ano=2026");
      expect(grade.status).toBe(200);
      expect(grade.body.ano).toBe(2026);
      expect(grade.body.linhas).toHaveLength(1);

      const celulas = new Map<string, string>(
        (grade.body.linhas[0].meses as Array<{ competencia: string; status: string }>).map((m) => [
          m.competencia,
          m.status,
        ]),
      );
      expect(celulas.get("2026-01")).toBe("NT"); // fora da vigência
      expect(celulas.get("2026-04")).toBe("PG"); // cobranca paga
      expect(celulas.get("2026-05")).toBe("atrasado"); // vencida não paga
      expect(celulas.get("2026-06")).toBe("PROP"); // marca sem cobrança
      expect(celulas.get("2026-07")).toBe("atrasado"); // cobrança gerada prevalece sobre marca DAP
      expect(celulas.get("2026-08")).toBe("sem_cobranca"); // vigente sem cobrança nem marca
      expect(celulas.get("2026-12")).toBe("aberto"); // futura em aberto
    } finally {
      await app.close();
    }
  });
});
