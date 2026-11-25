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

function linha240(entries: Array<[number, string]>): string {
  const b = Array.from({ length: 240 }, () => " ");
  for (const [idx, val] of entries) {
    for (let k = 0; k < val.length; k++) {
      b[idx + k] = val[k] ?? " ";
    }
  }
  return b.join("");
}

describe("5.2 — Conciliação bancária (liquidado, duplicado, nao_localizado, divergente, ignorado, mês fechado e resolver)", () => {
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

  it("classifica todos os estados de conciliação, respeita trava de mês fechado e resolve divergência sem movimentar dinheiro", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Conciliacao Fluxo",
      email: "gestor@concilfluxo.local",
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
        .send({ email: "gestor@concilfluxo.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const p1 = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Proprietario Concil",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0100",
        papel_principal: "proprietario",
      });
      const propId = p1.body.id as number;

      const resImovel = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Conciliacao",
          numero: "1",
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
          nome: "Inquilino Concil",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0101",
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
          fim: "2026-12-31",
          dia_vencimento: 10,
          aluguel_centavos: "100000",
          inquilinos: [{ pessoa_id: inqId, cota_pb: 10000 }],
        });
      const ctId = resCt.body.id as number;
      await ag.post(`/api/v1/contratos/${ctId}/ativar`).set("X-CSRF-Token", csrf).send({});

      // Gera cobranças de abril (será fechada), maio (será liquidada) e junho (terá valor insuficiente -> divergente)
      for (const comp of ["2026-04", "2026-05", "2026-06"]) {
        await ag
          .post(`/api/v1/financeiro/competencias/${comp}/gerar-cobrancas`)
          .set("X-CSRF-Token", csrf)
          .send({});
      }

      const cobAbr = (await ag.get("/api/v1/financeiro/cobrancas?competencia=2026-04")).body
        .dados[0].id as number;
      const cobMai = (await ag.get("/api/v1/financeiro/cobrancas?competencia=2026-05")).body
        .dados[0].id as number;
      const cobJun = (await ag.get("/api/v1/financeiro/cobrancas?competencia=2026-06")).body
        .dados[0].id as number;

      // Fecha 2026-04 deixando cobrança de abril aberta (com justificativa obrigatória)
      const fecharAbr = await ag
        .post("/api/v1/financeiro/fechamentos/2026-04/fechar")
        .set("X-CSRF-Token", csrf)
        .send({ justificativa: "Fechamento de abril com pendência para teste CNAB" });
      expect(fecharAbr.status).toBe(200);

      // Monta CNAB 240 sintético cobrindo:
      // 1) cobMai no dia do vencimento 2026-05-11 (10/05 é domingo -> efetivo 11/05) = 100000 -> liquidado
      // 2) cobMai repetida -> duplicado
      // 3) cobJun com valor menor (50000) -> divergente
      // 4) cobAbr (mês fechado) -> divergente (nunca grava em mês fechado)
      // 5) COB-999999 -> nao_localizado
      // 6) movimento 02 -> ignorado
      const cnab = [
        linha240([
          [0, "00100000"],
          [7, "0"],
        ]),
        linha240([
          [0, "0010001"],
          [7, "3"],
          [13, "T"],
          [15, "06"],
          [37, "NN1"],
          [81, "000000000100000"],
          [105, `COB-${cobMai}`],
        ]),
        linha240([
          [0, "0010001"],
          [7, "3"],
          [13, "U"],
          [15, "06"],
          [77, "000000000100000"],
          [137, "11052026"],
          [145, "12052026"],
        ]),
        linha240([
          [0, "0010001"],
          [7, "3"],
          [13, "T"],
          [15, "06"],
          [37, "NN2"],
          [81, "000000000100000"],
          [105, `COB-${cobMai}`],
        ]),
        linha240([
          [0, "0010001"],
          [7, "3"],
          [13, "U"],
          [15, "06"],
          [77, "000000000100000"],
          [137, "11052026"],
          [145, "12052026"],
        ]),
        linha240([
          [0, "0010001"],
          [7, "3"],
          [13, "T"],
          [15, "06"],
          [37, "NN3"],
          [81, "000000000100000"],
          [105, `COB-${cobJun}`],
        ]),
        linha240([
          [0, "0010001"],
          [7, "3"],
          [13, "U"],
          [15, "06"],
          [77, "000000000050000"],
          [137, "10062026"],
          [145, "11062026"],
        ]),
        linha240([
          [0, "0010001"],
          [7, "3"],
          [13, "T"],
          [15, "06"],
          [37, "NN4"],
          [81, "000000000100000"],
          [105, `COB-${cobAbr}`],
        ]),
        linha240([
          [0, "0010001"],
          [7, "3"],
          [13, "U"],
          [15, "06"],
          [77, "000000000100000"],
          [137, "10042026"],
          [145, "11042026"],
        ]),
        linha240([
          [0, "0010001"],
          [7, "3"],
          [13, "T"],
          [15, "06"],
          [37, "NN5"],
          [81, "000000000100000"],
          [105, "COB-999999"],
        ]),
        linha240([
          [0, "0010001"],
          [7, "3"],
          [13, "U"],
          [15, "06"],
          [77, "000000000100000"],
          [137, "10052026"],
          [145, "11052026"],
        ]),
        linha240([
          [0, "0010001"],
          [7, "3"],
          [13, "T"],
          [15, "02"],
          [37, "NN6"],
          [81, "000000000100000"],
          [105, "IGNORAR"],
        ]),
        linha240([
          [0, "0010001"],
          [7, "3"],
          [13, "U"],
          [15, "02"],
          [77, "000000000000000"],
          [137, "10052026"],
          [145, "10052026"],
        ]),
        linha240([[0, "00199999"]]),
      ].join("\n");

      const upload = await ag
        .post("/api/v1/conciliacao/arquivos")
        .set("X-CSRF-Token", csrf)
        .send({ nome_arquivo: "ret-completo.ret", formato: "cnab240", conteudo: cnab });
      expect(upload.status).toBe(201);

      const itensResp = await ag.get(
        `/api/v1/conciliacao/itens?arquivoId=${upload.body.arquivo.id}&limite=50`,
      );
      expect(itensResp.status).toBe(200);
      expect(itensResp.body.dados).toHaveLength(6);

      const porStatus = new Map<
        string,
        Array<{ id: number; cobranca_id: number | null; baixa_id: number | null }>
      >();
      for (const it of itensResp.body.dados as Array<{
        id: number;
        status: string;
        cobranca_id: number | null;
        baixa_id: number | null;
      }>) {
        const arr = porStatus.get(it.status) ?? [];
        arr.push(it);
        porStatus.set(it.status, arr);
      }
      expect(porStatus.get("liquidado")).toHaveLength(1);
      expect(porStatus.get("duplicado")).toHaveLength(1);
      expect(porStatus.get("divergente")).toHaveLength(2);
      expect(porStatus.get("nao_localizado")).toHaveLength(1);
      expect(porStatus.get("ignorado")).toHaveLength(1);

      // Cobrança de maio foi baixada pela conciliação; cobrança de abril (mês fechado) segue aberta
      const detMai = await ag.get(`/api/v1/financeiro/cobrancas/${cobMai}`);
      expect(detMai.body.status).toBe("paga");
      expect(detMai.body.baixas[0].origem).toBe("conciliacao");

      const detAbr = await ag.get(`/api/v1/financeiro/cobrancas/${cobAbr}`);
      expect(detAbr.body.status).toBe("aberta");

      const itemDivergId = porStatus.get("divergente")?.[0]?.id as number;
      const totalRazaoAntes = (await ag.get("/api/v1/financeiro/razao")).body.total as number;

      // Resolver exige justificativa >= 5 e não movimenta dinheiro
      const justCurta = await ag
        .post(`/api/v1/conciliacao/itens/${itemDivergId}/resolver`)
        .set("X-CSRF-Token", csrf)
        .send({ justificativa: "ok" });
      expect(justCurta.status).toBe(400);

      const resolverOk = await ag
        .post(`/api/v1/conciliacao/itens/${itemDivergId}/resolver`)
        .set("X-CSRF-Token", csrf)
        .send({ justificativa: "Tratado manualmente em acordo direto com inquilino" });
      expect(resolverOk.status).toBe(200);
      expect(resolverOk.body.status).toBe("resolvido");

      const totalRazaoDepois = (await ag.get("/api/v1/financeiro/razao")).body.total as number;
      expect(totalRazaoDepois).toBe(totalRazaoAntes);
    } finally {
      await app.close();
    }
  });
});
