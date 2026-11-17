import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import {
  ARMAZENAMENTO_ANEXOS_TOKEN,
  MemoriaArmazenamento,
} from "../../src/anexos/armazenamento.port.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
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

describe("0013_anexos — upload em 2 etapas, magic bytes, 10 MB, voter IDOR e auditoria download_anexo", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("recusa acima de 10 MB, rejeita extensão divergente por magic bytes, valida voter IDOR e audita download", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Anexos",
      email: "gestor@anexos.local",
      senha: "SenhaGestor!2026",
    });

    await db
      .insertInto("usuarios")
      .values({
        nome: "Financeiro Sem Cadastros",
        email: "fin@anexos.local",
        telefone: null,
        perfil: "financeiro",
        senha_hash: await hashSenha("SenhaFin!2026"),
        ativo: true,
        trocar_senha: false,
        cor_tema: null,
        deletado_em: null,
      })
      .execute();

    // Garante que financeiro NÃO tem permissão em cadastros (tem em financeiro)
    await db
      .insertInto("matriz_permissoes")
      .values([
        { perfil: "financeiro", modulo: "financeiro", acao: "ler", permitido: true },
        { perfil: "financeiro", modulo: "cadastros", acao: "ler", permitido: false },
      ])
      .onConflict((oc) =>
        oc.columns(["perfil", "modulo", "acao"]).doUpdateSet({ permitido: false }),
      )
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
      const storage = modulo.get<MemoriaArmazenamento>(ARMAZENAMENTO_ANEXOS_TOKEN);
      expect(storage).toBeInstanceOf(MemoriaArmazenamento);

      const srv = app.getHttpServer();
      const agGestor = request.agent(srv);
      const loginGestor = await agGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor@anexos.local", senha: "SenhaGestor!2026" });
      const csrfGestor = loginGestor.body.csrf as string;

      const agFin = request.agent(srv);
      await agFin
        .post("/api/v1/auth/login")
        .send({ email: "fin@anexos.local", senha: "SenhaFin!2026" });

      // Cria imóvel real para vincular o anexo
      const resImovel = await agGestor
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Gavião Peixoto",
          numero: "200",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230101",
          pretensao: "locacao",
          finalidade: "residencial",
          locado: false,
          local_chaves: "Chaveiro",
          proprietarios: [
            {
              nova_pessoa: {
                tipo_pessoa: "PF",
                nome: "Dona Anexo",
                cpf_cnpj: "52998224725",
                telefone: "(21) 98888-2222",
                papel_principal: "proprietario",
              },
              cota_pb: 10000,
            },
          ],
        });
      expect(resImovel.status).toBe(201);
      const imovelId = resImovel.body.id as number;

      // 1. Tamanho > 10 MB recusado na criação da sessão
      const resGrande = await agGestor
        .post("/api/v1/anexos/sessoes")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          entidade_tipo: "imovel",
          entidade_id: imovelId,
          categoria: "iptu",
          nome_original: "grande.pdf",
          mime_declarado: "application/pdf",
          tamanho_bytes: 10_485_761,
        });
      expect(resGrande.status).toBe(400);

      // 2. Extensão .pdf mas bytes são JPEG -> rejeitado no /confirmar
      const resSessaoFalso = await agGestor
        .post("/api/v1/anexos/sessoes")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          entidade_tipo: "imovel",
          entidade_id: imovelId,
          categoria: "iptu",
          nome_original: "falso.pdf",
          mime_declarado: "application/pdf",
          tamanho_bytes: 16,
        });
      expect(resSessaoFalso.status).toBe(201);
      const anexoFalsoId = resSessaoFalso.body.anexo.id as number;
      const bytesJpeg = Buffer.from([
        0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 1, 0, 1,
      ]);
      storage.gravarBytes(resSessaoFalso.body.anexo.drive_file_id as string, bytesJpeg);

      const resConfirmarFalso = await agGestor
        .post(`/api/v1/anexos/${anexoFalsoId}/confirmar`)
        .set("X-CSRF-Token", csrfGestor);
      expect(resConfirmarFalso.status).toBe(400);

      // 3. PDF real confirma, grava SHA-256 exato, e bloqueia download para perfil sem permissão na entidade dona
      const pdfBytes = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n", "utf8");
      const resSessaoPdf = await agGestor
        .post("/api/v1/anexos/sessoes")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          entidade_tipo: "imovel",
          entidade_id: imovelId,
          categoria: "iptu",
          nome_original: "../../iptu 2026\r\n.pdf",
          mime_declarado: "application/pdf",
          tamanho_bytes: pdfBytes.length,
        });
      expect(resSessaoPdf.status).toBe(201);
      const anexoPdfId = resSessaoPdf.body.anexo.id as number;
      storage.gravarBytes(resSessaoPdf.body.anexo.drive_file_id as string, pdfBytes);

      const resConfirmarPdf = await agGestor
        .post(`/api/v1/anexos/${anexoPdfId}/confirmar`)
        .set("X-CSRF-Token", csrfGestor);
      expect(resConfirmarPdf.status).toBe(200);
      expect(resConfirmarPdf.body.status).toBe("disponivel");
      expect(resConfirmarPdf.body.sha256).toBe(createHash("sha256").update(pdfBytes).digest("hex"));

      // Financeiro sem cadastros.ler recebe 403 ao baixar anexo de imóvel (voter IDOR)
      const resDownloadProibido = await agFin.get(`/api/v1/anexos/${anexoPdfId}/download`);
      expect(resDownloadProibido.status).toBe(403);

      // Gestor baixa com streaming, headers seguros e auditoria download_anexo
      const resDownloadOk = await agGestor.get(`/api/v1/anexos/${anexoPdfId}/download`);
      expect(resDownloadOk.status).toBe(200);
      expect(resDownloadOk.headers["x-content-type-options"]).toBe("nosniff");
      expect(resDownloadOk.headers["content-disposition"]).not.toContain("\r");
      expect(resDownloadOk.headers["content-disposition"]).not.toContain("..");

      const resAuditDownload = await agGestor.get(
        "/api/v1/auditoria?entidade=anexo&acao=download_anexo",
      );
      expect(resAuditDownload.status).toBe(200);
      expect(resAuditDownload.body.dados).toHaveLength(1);
    } finally {
      await app.close();
    }
  });
});
