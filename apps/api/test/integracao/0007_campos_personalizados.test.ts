import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { CamposPersonalizadosService } from "../../src/nucleo/campos-personalizados/campos-personalizados.service.js";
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

describe("0007_campos_personalizados — definição, validação, permissões e preservação", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
    // isola o teste dos campos semeados pela 0056
    await sql`DELETE FROM public.campos_personalizados`.execute(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("cria, valida tipos dinheiro/selecao, bloqueia escrita sem permissão e preserva valor ao desativar", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Campos",
      email: "gestor@campos.local",
      senha: "SenhaGestor!2026",
    });

    await db
      .insertInto("usuarios")
      .values({
        nome: "Adm Campos",
        email: "adm@campos.local",
        telefone: null,
        perfil: "administrativo",
        senha_hash: await hashSenha("SenhaAdm!2026"),
        ativo: true,
        trocar_senha: false,
        cor_tema: null,
        deletado_em: null,
      })
      .execute();

    await db
      .insertInto("matriz_permissoes")
      .values({
        perfil: "administrativo",
        modulo: "nucleo",
        acao: "ler",
        permitido: true,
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
      const service = modulo.get(CamposPersonalizadosService);

      const agGestor = request.agent(srv);
      const loginGestor = await agGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor@campos.local", senha: "SenhaGestor!2026" });
      const csrfGestor = loginGestor.body.csrf as string;

      const agAdm = request.agent(srv);
      const loginAdm = await agAdm
        .post("/api/v1/auth/login")
        .send({ email: "adm@campos.local", senha: "SenhaAdm!2026" });
      const csrfAdm = loginAdm.body.csrf as string;

      // Administrativo com nucleo.ler não cria campo (precisa nucleo.gerenciar)
      const resProibido = await agAdm
        .post("/api/v1/campos-personalizados")
        .set("X-CSRF-Token", csrfAdm)
        .send({
          tipo_registro: "imovel",
          chave: "taxa_extra",
          rotulo: "Taxa extra",
          tipo_campo: "dinheiro",
        });
      expect(resProibido.status).toBe(403);

      // Gestor cria campo dinheiro e campo seleção
      const resDinheiro = await agGestor
        .post("/api/v1/campos-personalizados")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_registro: "imovel",
          chave: "taxa_extra",
          rotulo: "Taxa extra",
          tipo_campo: "dinheiro",
          obrigatorio: true,
        });
      expect(resDinheiro.status).toBe(201);
      const idDinheiro = resDinheiro.body.id as number;

      const resSelecao = await agGestor
        .post("/api/v1/campos-personalizados")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_registro: "imovel",
          chave: "posicao_solar",
          rotulo: "Posição solar",
          tipo_campo: "selecao",
          opcoes: ["nascente", "poente"],
          obrigatorio: false,
        });
      expect(resSelecao.status).toBe(201);

      // Seleção sem opções falha na validação Zod
      const resSemOpcoes = await agGestor
        .post("/api/v1/campos-personalizados")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_registro: "imovel",
          chave: "invalido_sel",
          rotulo: "Inválido",
          tipo_campo: "selecao",
        });
      expect(resSemOpcoes.status).toBe(400);

      // Administrativo lê definições com GET /campos-personalizados?tipo=imovel
      const resListaAdm = await agAdm.get("/api/v1/campos-personalizados?tipo=imovel");
      expect(resListaAdm.status).toBe(200);
      expect(resListaAdm.body.dados).toHaveLength(2);

      // Valida persistência usando definições do banco
      const gravado = await service.validarValores("imovel", {
        taxa_extra: "45000",
        posicao_solar: "nascente",
      });
      expect(gravado).toEqual({
        taxa_extra: "45000",
        posicao_solar: "nascente",
      });

      await expect(
        service.validarValores("imovel", {
          taxa_extra: 450,
          posicao_solar: "nascente",
        }),
      ).rejects.toThrow();

      await expect(
        service.validarValores("imovel", {
          taxa_extra: "45000",
          posicao_solar: "sul",
        }),
      ).rejects.toThrow();

      // Gestor desativa taxa_extra (nunca apaga dado)
      const resDesativar = await agGestor
        .patch(`/api/v1/campos-personalizados/${idDinheiro}`)
        .set("X-CSRF-Token", csrfGestor)
        .send({ ativo: false });
      expect(resDesativar.status).toBe(200);
      expect(resDesativar.body.ativo).toBe(false);

      // Novo salvamento do registro atualiza outro campo e preserva o valor já gravado do campo desativado
      const atualizado = await service.validarValores(
        "imovel",
        { posicao_solar: "poente" },
        gravado,
      );
      expect(atualizado).toEqual({
        taxa_extra: "45000",
        posicao_solar: "poente",
      });

      // Filtro apenasAtivos=true omite campo desativado
      const resAtivos = await agAdm.get(
        "/api/v1/campos-personalizados?tipo=imovel&apenasAtivos=true",
      );
      expect(resAtivos.status).toBe(200);
      expect(resAtivos.body.dados).toHaveLength(1);
      expect(resAtivos.body.dados[0].chave).toBe("posicao_solar");

      // Auditoria registrou criação e desativação de campo personalizado
      const resAudit = await agGestor.get("/api/v1/auditoria?entidade=campo_personalizado");
      expect(resAudit.status).toBe(200);
      expect(resAudit.body.dados.length).toBeGreaterThanOrEqual(3);
    } finally {
      await app.close();
    }
  });
});
