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

const PARSER_BINARIO = (
  res: { on: (ev: string, cb: (chunk: Buffer) => void) => void },
  cb: (err: Error | null, body: Buffer) => void,
) => {
  const chunks: Buffer[] = [];
  res.on("data", (chunk: Buffer) => chunks.push(chunk));
  res.on("end", () => cb(null, Buffer.concat(chunks)));
};

function extrairTextoPdf(pdfLatin1: string): string {
  const chunks = Array.from(pdfLatin1.matchAll(/<([0-9a-fA-F]+)>/g), (m) =>
    Buffer.from(m[1] ?? "", "hex").toString("latin1"),
  );
  return chunks.join("").replace(/\u00a0/g, " ");
}

function contemTextoNoPdf(pdfLatin1: string, texto: string): boolean {
  return pdfLatin1.includes(texto) || extrairTextoPdf(pdfLatin1).includes(texto);
}

describe("3.5 — PDFs de modelo de contrato editável (versionado) e carta de reajuste", () => {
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

  it("gera modelo.pdf com lacunas em campos vazios, preserva versões antigas no PUT e gera carta.pdf de reajuste", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Docs",
      email: "gestor@docs.local",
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
        .send({ email: "gestor@docs.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      // Setup proprietário, imóvel, inquilino, contrato e índice
      const resProp = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Proprietário Docs",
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
          logradouro: "Rua Gavião Peixoto",
          numero: "120",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230101",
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
          nome: "Inquilino Docs",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0002",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
        });
      const inqId = resInq.body.id as number;

      const resContrato = await ag
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          inicio: "2026-01-01",
          fim: "2026-12-31",
          dia_vencimento: 10,
          aluguel_centavos: "250000",
          indice_reajuste: "IGP-M",
          inquilinos: [{ pessoa_id: inqId, cota_pb: 10000 }],
        });
      const contratoId = resContrato.body.id as number;

      await ag.post(`/api/v1/contratos/${contratoId}/ativar`).set("X-CSRF-Token", csrf).send({});

      // 1. Lista modelos de contrato iniciais -> já vem versão 1
      const resModelos1 = await ag.get("/api/v1/modelos-contrato");
      expect(resModelos1.status).toBe(200);
      expect(resModelos1.body.dados.length).toBeGreaterThanOrEqual(1);
      const modeloId = resModelos1.body.dados[0].id as number;
      expect(resModelos1.body.dados[0].versao_atual).toBe(1);

      // 2. PUT atualiza modelo criando versão 2 e NÃO apaga versão 1
      const novoTexto =
        "Contrato {{contrato_codigo}} referente a {{imovel_endereco}}. Aluguel {{aluguel_formatado}}. Campo extra: {{campo_nao_preenchido}}.";
      const resPut = await ag
        .put(`/api/v1/modelos-contrato/${modeloId}`)
        .set("X-CSRF-Token", csrf)
        .send({ titulo: "Modelo Customizado", texto: novoTexto });
      expect(resPut.status).toBe(200);
      expect(resPut.body.versao_atual).toBe(2);
      expect(resPut.body.versoes).toHaveLength(2);
      expect(resPut.body.versoes.map((v: { versao: number }) => v.versao)).toEqual([2, 1]);

      // 3. Gera modelo.pdf -> começa %PDF, preenche aluguel e transforma {{campo_nao_preenchido}} em lacuna (não {{x}})
      const resModeloPdf = await ag
        .get(`/api/v1/contratos/${contratoId}/documentos/modelo.pdf`)
        .buffer(true)
        .parse(PARSER_BINARIO);
      expect(resModeloPdf.status).toBe(200);
      expect(resModeloPdf.headers["content-type"]).toContain("application/pdf");
      const textoPdfModelo = (resModeloPdf.body as Buffer).toString("latin1");
      expect(textoPdfModelo.startsWith("%PDF-")).toBe(true);
      expect(contemTextoNoPdf(textoPdfModelo, "CT00001")).toBe(true);
      expect(contemTextoNoPdf(textoPdfModelo, "R$ 2.500,00")).toBe(true);
      expect(contemTextoNoPdf(textoPdfModelo, "____________")).toBe(true);
      expect(contemTextoNoPdf(textoPdfModelo, "{{campo_nao_preenchido}}")).toBe(false);

      // 4. Restaurar texto original cria versão 3 preservando v1 e v2
      const resRestaurar = await ag
        .put(`/api/v1/modelos-contrato/${modeloId}`)
        .set("X-CSRF-Token", csrf)
        .send({ restaurar_original: true });
      expect(resRestaurar.status).toBe(200);
      expect(resRestaurar.body.versao_atual).toBe(3);
      expect(resRestaurar.body.versoes).toHaveLength(3);

      // 5. Reajuste 10% (R$ 2.500,00 -> R$ 2.750,00) e geração da carta.pdf
      await ag
        .post("/api/v1/indices-economicos")
        .set("X-CSRF-Token", csrf)
        .send({ indice: "IGP-M", competencia: "2027-01", variacao_pb: 1000 });

      const resReaj = await ag
        .post(`/api/v1/contratos/${contratoId}/reajustes`)
        .set("X-CSRF-Token", csrf)
        .send({ competencia: "2027-01", indice: "IGP-M" });
      expect(resReaj.status).toBe(201);
      const reajusteId = resReaj.body.id as number;

      const resCartaPdf = await ag
        .get(`/api/v1/contratos/${contratoId}/reajustes/${reajusteId}/carta.pdf`)
        .buffer(true)
        .parse(PARSER_BINARIO);
      expect(resCartaPdf.status).toBe(200);
      expect(resCartaPdf.headers["content-type"]).toContain("application/pdf");
      const textoPdfCarta = (resCartaPdf.body as Buffer).toString("latin1");
      expect(textoPdfCarta.startsWith("%PDF-")).toBe(true);
      expect(contemTextoNoPdf(textoPdfCarta, "CT00001")).toBe(true);
      expect(contemTextoNoPdf(textoPdfCarta, "R$ 2.500,00")).toBe(true);
      expect(contemTextoNoPdf(textoPdfCarta, "R$ 2.750,00")).toBe(true);
    } finally {
      await app.close();
    }
  });
});
