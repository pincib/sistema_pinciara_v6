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

describe("7.4 — Tributos e IPTU parcelado (residuais nas primeiras cotas, UNIQUE e CSV RFC 4180)", () => {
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

  it("parcela IPTU R$ 1.000,00 em 3 cotas (33334 + 33333 + 33333), impede duplicidade por UNIQUE e exporta CSV com ';' e vírgula", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Tributos",
      email: "gestor@tributos.local",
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
        .send({ email: "gestor@tributos.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const prop = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Prop Tributo",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0401",
        papel_principal: "proprietario",
      });
      const imov = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Tributo",
          numero: "400",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: prop.body.id, cota_pb: 10000 }],
        });
      const imovelId = imov.body.id as number;

      // 1. IPTU parcelado R$ 1.000,00 em 3 cotas (centavos residuais na primeira cota)
      const parc = await ag.post("/api/v1/tributos/iptu-parcelado").set("X-CSRF-Token", csrf).send({
        imovel_id: imovelId,
        exercicio: 2026,
        valor_total_centavos: "100000",
        quantidade_cotas: 3,
        competencia_inicial: "2026-02",
        dia_vencimento: 15,
      });
      expect(parc.status).toBe(201);
      expect(parc.body.cotas).toHaveLength(3);
      const valores = parc.body.cotas.map((c: { valor_centavos: string }) => c.valor_centavos);
      expect(valores).toEqual(["33334", "33333", "33333"]);
      const soma = valores.reduce((acc: bigint, v: string) => acc + BigInt(v), 0n);
      expect(soma).toBe(100000n);
      expect(parc.body.cotas.map((c: { competencia: string }) => c.competencia)).toEqual([
        "2026-02",
        "2026-03",
        "2026-04",
      ]);

      // 2. Repetir mesma cota/exercício para o mesmo imóvel recusa (UNIQUE)
      const dup = await ag.post("/api/v1/tributos").set("X-CSRF-Token", csrf).send({
        imovel_id: imovelId,
        tipo: "iptu",
        exercicio: 2026,
        numero_cota: 1,
        vencimento: "2026-02-15",
        valor_centavos: "33334",
      });
      expect(dup.status).toBe(422);

      // 3. Outro tributo (funesbom) + relatório CSV RFC 4180 com ';' e decimal vírgula
      const fun = await ag.post("/api/v1/tributos").set("X-CSRF-Token", csrf).send({
        imovel_id: imovelId,
        tipo: "funesbom",
        exercicio: 2026,
        numero_cota: 1,
        competencia: "2026-02",
        vencimento: "2026-02-20",
        valor_centavos: "12550",
      });
      expect(fun.status).toBe(201);

      const csv = await ag.get("/api/v1/tributos/relatorio.csv?competencia=2026-02");
      expect(csv.status).toBe(200);
      expect(csv.headers["content-type"]).toContain("text/csv");
      expect(csv.text).toContain(";");
      expect(csv.text).toContain("\r\n");
      expect(csv.text).toContain("333,34");
      expect(csv.text).toContain("125,50");
    } finally {
      await app.close();
    }
  });
});
