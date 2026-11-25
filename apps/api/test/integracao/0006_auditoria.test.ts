import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { AuditoriaService } from "../../src/nucleo/auditoria/auditoria.service.js";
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

describe("0006_auditoria — auditoria append-only, hash encadeado e mascaramento", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("gera trilha em escritas, mascara campos sensíveis, bloqueia mutação SQL e detecta adulteração", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Audit",
      email: "gestor@audit.local",
      senha: "SenhaGestor!2026",
    });

    await db
      .insertInto("usuarios")
      .values({
        nome: "Comercial Audit",
        email: "comercial@audit.local",
        telefone: null,
        perfil: "administrativo",
        senha_hash: await hashSenha("SenhaOp!2026"),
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
      const auditoriaService = modulo.get(AuditoriaService);

      // Falha de login não grava na cadeia global de auditoria (evita lock advisory global)
      const resFalha = await request(srv)
        .post("/api/v1/auth/login")
        .send({ email: "gestor@audit.local", senha: "errada" });
      expect(resFalha.status).toBe(401);
      const falhasAuditadas = await db
        .selectFrom("auditoria")
        .select("id")
        .where("acao", "=", "falha_login")
        .execute();
      expect(falhasAuditadas).toHaveLength(0);

      const agGestor = request.agent(srv);
      const loginGestor = await agGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor@audit.local", senha: "SenhaGestor!2026" });
      const csrfGestor = loginGestor.body.csrf as string;

      const agComercial = request.agent(srv);
      await agComercial
        .post("/api/v1/auth/login")
        .send({ email: "comercial@audit.local", senha: "SenhaOp!2026" });

      // Cria usuário via API -> gera auditoria sem senha/senha_hash
      const resCriar = await agGestor
        .post("/api/v1/usuarios")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          nome: "Pessoa Auditada",
          email: "auditada@audit.local",
          perfil: "financeiro",
        });
      expect(resCriar.status).toBe(201);

      // Registra evento com CPF e senha para provar mascaramento em antes/depois
      await auditoriaService.registrar(db, {
        usuarioId: loginGestor.body.usuario.id as number,
        ip: "127.0.0.1",
        acao: "criar",
        entidade: "pessoa_teste",
        entidadeId: "99",
        antes: null,
        depois: {
          nome: "Teste",
          cpf_cnpj: "12345678901",
          senha: "segredo-nao-pode-vazar",
          token: "tok-nao-pode-vazar",
        },
      });

      // Não-gestor não acessa GET /auditoria
      expect((await agComercial.get("/api/v1/auditoria")).status).toBe(403);

      // Gestor lista auditoria com filtro
      const resAudit = await agGestor.get("/api/v1/auditoria?entidade=pessoa_teste");
      expect(resAudit.status).toBe(200);
      expect(resAudit.body.dados).toHaveLength(1);
      const reg = resAudit.body.dados[0];
      expect(reg.depois.cpf_cnpj).toBe("***.***.789-**");
      expect(reg.depois.senha).toBe("[OMITIDO]");
      expect(reg.depois.token).toBe("[OMITIDO]");
      expect(JSON.stringify(resAudit.body)).not.toContain("12345678901");
      expect(JSON.stringify(resAudit.body)).not.toContain("segredo-nao-pode-vazar");

      // Nenhum registro de usuário na auditoria contém senha_hash ou senhaTemporaria
      const resAuditUsuarios = await agGestor.get("/api/v1/auditoria?entidade=usuario");
      const textoUsuarios = JSON.stringify(resAuditUsuarios.body);
      expect(textoUsuarios).not.toContain("$argon2id$");
      expect(textoUsuarios).not.toContain(resCriar.body.senhaTemporaria);

      // Verifica cadeia íntegra
      const verifOk = await auditoriaService.verificarCadeia();
      expect(verifOk.integra).toBe(true);
      expect(verifOk.total).toBeGreaterThanOrEqual(4);

      // UPDATE, DELETE e TRUNCATE diretos no banco falham pela trigger
      await expect(
        sql`UPDATE public.auditoria SET entidade = 'adulterado' WHERE id = ${reg.id}`.execute(db),
      ).rejects.toThrow(/REGRA_NEGOCIO/);

      await expect(
        sql`DELETE FROM public.auditoria WHERE id = ${reg.id}`.execute(db),
      ).rejects.toThrow(/REGRA_NEGOCIO/);

      await expect(sql`TRUNCATE TABLE public.auditoria`.execute(db)).rejects.toThrow(
        /REGRA_NEGOCIO/,
      );

      // Simula adulteração desativando trigger somente neste teste e confirma detecção pela verificação
      await sql`ALTER TABLE public.auditoria DISABLE TRIGGER trg_auditoria_nao_muda_row`.execute(
        db,
      );
      await sql`UPDATE public.auditoria SET entidade = 'adulterado' WHERE id = ${reg.id}`.execute(
        db,
      );
      await sql`ALTER TABLE public.auditoria ENABLE TRIGGER trg_auditoria_nao_muda_row`.execute(db);

      const verifAdulterada = await auditoriaService.verificarCadeia();
      expect(verifAdulterada.integra).toBe(false);
      expect(verifAdulterada.primeiroErroId).toBe(BigInt(reg.id));
    } finally {
      await app.close();
    }
  });
});
