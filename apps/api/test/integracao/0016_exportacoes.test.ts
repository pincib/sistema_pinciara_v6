import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import ExcelJS from "exceljs";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { ExportacoesService } from "../../src/nucleo/exportacoes/exportacoes.service.js";
import { criarPrimeiroGestor } from "../../src/nucleo/usuarios/criar-gestor.js";
import { criarBanco, fecharPool, obterUrlBancoTeste } from "../../src/shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../src/shared-kernel/banco.module.js";
import { hashSenha } from "../../src/shared-kernel/senha.js";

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

describe("2.8 — Exportações (xlsx, pdf, csv), formatação monetária, segurança e auditoria", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("gera XLSX/PDF/CSV válidos com ; e formatação monetária, bloqueia sem permissão 403 e registra auditoria exportar", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Export",
      email: "gestor@export.local",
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
        .send({ email: "gestor@export.local", senha: "SenhaGestor!2026" });
      const csrfGestor = loginGestor.body.csrf as string;

      // Cria usuário comercial (tem cadastros.ler, não tem financeiro.ler)
      await db
        .insertInto("usuarios")
        .values({
          nome: "Comercial Export",
          email: "comercial@export.local",
          telefone: null,
          perfil: "comercial",
          senha_hash: await hashSenha("SenhaComercial!2026"),
          ativo: true,
          trocar_senha: false,
          cor_tema: null,
          deletado_em: null,
        })
        .execute();

      const agComercial = request.agent(srv);
      const loginCom = await agComercial
        .post("/api/v1/auth/login")
        .send({ email: "comercial@export.local", senha: "SenhaComercial!2026" });
      expect(loginCom.status).toBe(200);

      await db
        .insertInto("matriz_permissoes")
        .values({
          perfil: "comercial",
          modulo: "cadastros",
          acao: "ler",
          permitido: true,
        })
        .execute();

      // Cria pessoa (incluindo nome potencialmente perigoso para testar formula-injection & RFC 4180)
      const resPessoa = await agGestor
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_pessoa: "PF",
          nome: "=SUM(1;2) Fulano",
          cpf_cnpj: "52998224725",
          telefone: "(21) 99999-0001",
          papel_principal: "proprietario",
        });
      expect(resPessoa.status).toBe(201);

      const resImovel = await agGestor
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Moreira César",
          numero: "220",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230062",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: resPessoa.body.id as number, cota_pb: 10000 }],
        });
      expect(resImovel.status).toBe(201);

      // 1. Exportação XLSX de pessoas -> cabeçalho ZIP PK e workbook legível com CPF mascarado
      const resXlsx = await agGestor
        .get("/api/v1/exportacoes/pessoas?formato=xlsx")
        .buffer(true)
        .parse(PARSER_BINARIO);
      expect(resXlsx.status).toBe(200);
      expect(resXlsx.headers["content-type"]).toContain("spreadsheetml.sheet");
      const xlsxBuf = resXlsx.body as Buffer;
      expect(xlsxBuf.subarray(0, 2).toString("utf8")).toBe("PK");

      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(xlsxBuf as unknown as ArrayBuffer);
      const ws = wb.worksheets[0];
      expect(ws).toBeDefined();
      const cabecalho = ws?.getRow(1).values as unknown[];
      expect(cabecalho).toContain("Código");
      expect(cabecalho).toContain("Nome");
      const linha2Text = JSON.stringify(ws?.getRow(2).values);
      expect(linha2Text).toContain("***.***.247-**");
      expect(linha2Text).not.toContain("52998224725");

      // 2. Exportação PDF de imóveis -> começa com %PDF
      const resPdfIm = await agGestor
        .get("/api/v1/exportacoes/imoveis?formato=pdf")
        .buffer(true)
        .parse(PARSER_BINARIO);
      expect(resPdfIm.status).toBe(200);
      expect(resPdfIm.headers["content-type"]).toContain("application/pdf");
      const pdfImText = (resPdfIm.body as Buffer).toString("latin1");
      expect(pdfImText.startsWith("%PDF-")).toBe(true);

      // 3. Exportação CSV de pessoas -> separador ; e formula injection neutralizada
      const resCsvPessoas = await agGestor.get("/api/v1/exportacoes/pessoas?formato=csv");
      expect(resCsvPessoas.status).toBe(200);
      expect(resCsvPessoas.headers["content-type"]).toContain("text/csv");
      expect(resCsvPessoas.text).toContain(";");
      expect(resCsvPessoas.text).toContain("'=SUM(1;2) Fulano");
      expect(resCsvPessoas.text).toContain("***.***.247-**");

      // 4. Exportação monetária (cobrancas): com financeiro desligado responde 404; quando religado formata R$ 1.500,50
      const resCobDesligado = await agGestor.get("/api/v1/exportacoes/cobrancas?formato=csv");
      expect(resCobDesligado.status).toBe(404);

      await db
        .updateTable("modulos_ativos")
        .set({ ativo: true, ativado_em: new Date(), desativado_em: null })
        .where("nome", "in", ["contratos", "financeiro"])
        .execute();

      const exportacoesSvc = app.get(ExportacoesService);
      exportacoesSvc.registrarProvedor({
        listagem: "cobrancas",
        modulo: "financeiro",
        acao: "ler",
        titulo: "Cobranças",
        colunas: [
          { chave: "competencia", titulo: "Competência", tipo: "texto" },
          { chave: "valor_centavos", titulo: "Valor", tipo: "dinheiro" },
        ],
        consultarLinhas: async () => [{ competencia: "2026-11", valor_centavos: 150050n }],
      });

      // Usuário comercial tem cadastros.ler (200 em pessoas) e NÃO tem financeiro.ler (403 em cobrancas)
      const resComPessoas = await agComercial.get("/api/v1/exportacoes/pessoas?formato=csv");
      expect(resComPessoas.status).toBe(200);

      const resSemPerm = await agComercial.get("/api/v1/exportacoes/cobrancas?formato=csv");
      expect(resSemPerm.status).toBe(403);
      expect(resSemPerm.body.erro.codigo).toBe("SEM_PERMISSAO");

      // Gestor exporta cobranças CSV e PDF
      const resCobCsv = await agGestor.get("/api/v1/exportacoes/cobrancas?formato=csv");
      expect(resCobCsv.status).toBe(200);
      expect(resCobCsv.text).toContain("Competência;Valor");
      expect(resCobCsv.text).toContain("2026-11;1500,50");

      const resCobPdf = await agGestor
        .get("/api/v1/exportacoes/cobrancas?formato=pdf")
        .buffer(true)
        .parse(PARSER_BINARIO);
      expect(resCobPdf.status).toBe(200);
      const pdfCobText = (resCobPdf.body as Buffer).toString("latin1");
      expect(pdfCobText.startsWith("%PDF-")).toBe(true);
      const hexValor = Buffer.from("R$ 1.500,50", "latin1").toString("hex");
      const hexCabecalho = Buffer.from("Competência", "latin1").toString("hex");
      expect(pdfCobText.toLowerCase()).toContain(hexValor);
      expect(pdfCobText.toLowerCase()).toContain(hexCabecalho);

      // 5. Formato inválido -> 400
      const resInv = await agGestor.get("/api/v1/exportacoes/pessoas?formato=docx");
      expect(resInv.status).toBe(400);

      // 6. Auditoria registrou ação exportar
      const logsExport = await db
        .selectFrom("auditoria")
        .select(["acao", "entidade", "entidade_id"])
        .where("acao", "=", "exportar")
        .execute();
      expect(logsExport.length).toBeGreaterThanOrEqual(5);
    } finally {
      await app.close();
    }
  });
});
