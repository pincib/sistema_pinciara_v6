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

describe("0008_listas_configuracoes — listas do sistema e campos obrigatórios do PRD", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("carrega listas iniciais, edita listas, desliga campo opcional e trava obrigatórios do PRD", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Listas",
      email: "gestor@listas.local",
      senha: "SenhaGestor!2026",
    });

    await db
      .insertInto("usuarios")
      .values({
        nome: "Adm Listas",
        email: "adm@listas.local",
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

      const agGestor = request.agent(srv);
      const loginGestor = await agGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor@listas.local", senha: "SenhaGestor!2026" });
      const csrfGestor = loginGestor.body.csrf as string;

      const agAdm = request.agent(srv);
      const loginAdm = await agAdm
        .post("/api/v1/auth/login")
        .send({ email: "adm@listas.local", senha: "SenhaAdm!2026" });
      const csrfAdm = loginAdm.body.csrf as string;

      // Carga inicial das 3 listas
      const resPortais = await agAdm.get("/api/v1/listas/portais_origem");
      expect(resPortais.status).toBe(200);
      expect(resPortais.body.dados.map((i: { nome: string }) => i.nome)).toEqual([
        "ZAP",
        "Viva Real",
        "OLX",
        "Site",
        "Indicação",
        "Outro",
      ]);

      const resPisos = await agAdm.get("/api/v1/listas/tipos_piso");
      expect(resPisos.status).toBe(200);
      expect(resPisos.body.dados).toHaveLength(6);

      const resTipos = await agAdm.get("/api/v1/listas/tipos_imovel");
      expect(resTipos.status).toBe(200);
      expect(resTipos.body.dados).toHaveLength(12);
      const codigos = resTipos.body.dados.map((i: { codigo: string }) => i.codigo);
      expect(codigos).toEqual(
        expect.arrayContaining([
          "LO",
          "AC",
          "TE",
          "CA",
          "AP",
          "FL",
          "CO",
          "GA",
          "SA",
          "CH",
          "PR",
          "IL",
        ]),
      );

      // Administrativo com nucleo.ler não altera lista nem configuração
      const resProibidoLista = await agAdm
        .post("/api/v1/listas/portais_origem")
        .set("X-CSRF-Token", csrfAdm)
        .send({ nome: "QuintoAndar" });
      expect(resProibidoLista.status).toBe(403);

      // Gestor adiciona portal e depois desativa sem apagar
      const resAddPortal = await agGestor
        .post("/api/v1/listas/portais_origem")
        .set("X-CSRF-Token", csrfGestor)
        .send({ nome: "Imovelweb" });
      expect(resAddPortal.status).toBe(201);
      const idPortal = resAddPortal.body.id as number;

      const resDesativarPortal = await agGestor
        .patch(`/api/v1/listas/portais_origem/${idPortal}`)
        .set("X-CSRF-Token", csrfGestor)
        .send({ ativo: false });
      expect(resDesativarPortal.status).toBe(200);
      expect(resDesativarPortal.body.ativo).toBe(false);

      const resSomenteAtivos = await agAdm.get("/api/v1/listas/portais_origem?apenasAtivos=true");
      expect(resSomenteAtivos.body.dados).toHaveLength(6);

      // Configuração de cadastros: lista todos e permite desligar campo opcional
      const resConfigs = await agAdm.get("/api/v1/configuracoes/cadastros?tipo=imovel");
      expect(resConfigs.status).toBe(200);
      const camposImovel = resConfigs.body.dados as Array<{
        campo: string;
        travado_prd: boolean;
        ativo: boolean;
        obrigatorio: boolean;
      }>;
      expect(camposImovel.find((c) => c.campo === "cep")?.travado_prd).toBe(true);
      expect(camposImovel.find((c) => c.campo === "condicoes_comerciais")?.travado_prd).toBe(false);

      const resDesligarOpcional = await agGestor
        .put("/api/v1/configuracoes/cadastros")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          itens: [
            {
              tipo_registro: "imovel",
              campo: "condicoes_comerciais",
              ativo: false,
              obrigatorio: false,
            },
          ],
        });
      expect(resDesligarOpcional.status).toBe(200);
      const atualizadoOpcional = resDesligarOpcional.body.dados.find(
        (c: { tipo_registro: string; campo: string }) =>
          c.tipo_registro === "imovel" && c.campo === "condicoes_comerciais",
      );
      expect(atualizadoOpcional.ativo).toBe(false);

      // Tentar desligar ou tirar obrigatoriedade de campo obrigatório do PRD -> REGRA_NEGOCIO (422)
      const resDesligarPrd = await agGestor
        .put("/api/v1/configuracoes/cadastros")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          itens: [
            {
              tipo_registro: "imovel",
              campo: "cep",
              ativo: false,
              obrigatorio: false,
            },
          ],
        });
      expect(resDesligarPrd.status).toBe(422);
      expect(resDesligarPrd.body.erro.codigo).toBe("REGRA_NEGOCIO");

      const resOpcionalPrd = await agGestor
        .put("/api/v1/configuracoes/cadastros")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          itens: [
            {
              tipo_registro: "imovel",
              campo: "local_chaves",
              ativo: true,
              obrigatorio: false,
            },
          ],
        });
      expect(resOpcionalPrd.status).toBe(422);
      expect(resOpcionalPrd.body.erro.codigo).toBe("REGRA_NEGOCIO");
    } finally {
      await app.close();
    }
  });
});
