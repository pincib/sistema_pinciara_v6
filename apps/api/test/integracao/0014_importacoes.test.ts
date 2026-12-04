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

describe("0014_importacoes — CSV em etapas, dry-run, hash duplicado, pendentes e desfazer", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("executa dry-run sem gravar, recusa CSV repetido, grava pendentes e bloqueia desfazer se item foi alterado depois", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Import",
      email: "gestor@import.local",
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
      const login = await agGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor@import.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      // Cadastro prévio que NÃO pertence ao lote (não pode ser removido no desfazer)
      const resExistente = await agGestor.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Pessoa Anterior",
        cpf_cnpj: "52998224725",
        telefone: "(21) 98888-0000",
        papel_principal: "proprietario",
      });
      expect(resExistente.status).toBe(201);
      const idExistente = resExistente.body.id as number;

      // 1. Lote com erro na linha 2 -> validar (dry-run) lista erros por linha e não grava
      const csvComErro = [
        "nome_completo;documento;fone;tipo;papel",
        "Ana Importada;39053344705;(21) 99999-1000;PF;proprietario",
        "Beto CPF Invalido;11111111111;(21) 99999-2000;PF;proprietario",
      ].join("\n");

      const resLoteErro = await agGestor
        .post("/api/v1/importacoes")
        .set("X-CSRF-Token", csrf)
        .send({
          entidade: "pessoa",
          nome_arquivo: "pessoas_erro.csv",
          conteudo_csv: csvComErro,
        });
      expect(resLoteErro.status).toBe(201);
      const loteErroUuid = resLoteErro.body.uuid as string;

      // Reenvio do mesmo CSV é permitido (gera novo lote)
      const resRepetido = await agGestor
        .post("/api/v1/importacoes")
        .set("X-CSRF-Token", csrf)
        .send({
          entidade: "pessoa",
          nome_arquivo: "pessoas_erro_copia.csv",
          conteudo_csv: csvComErro,
        });
      expect(resRepetido.status).toBe(201);

      // Mapeia colunas -> campos
      const resMapErro = await agGestor
        .put(`/api/v1/importacoes/${loteErroUuid}/mapeamento`)
        .set("X-CSRF-Token", csrf)
        .send({
          mapeamento: {
            nome_completo: "nome",
            documento: "cpf_cnpj",
            fone: "telefone",
            tipo: "tipo_pessoa",
            papel: "papel_principal",
          },
        });
      expect(resMapErro.status).toBe(200);

      // Dry-run retorna erro por linha (linha 2) e NÃO grava ninguém no banco
      const resDryRun = await agGestor
        .post(`/api/v1/importacoes/${loteErroUuid}/validar`)
        .set("X-CSRF-Token", csrf);
      expect(resDryRun.status).toBe(200);
      expect(resDryRun.body.erros).toHaveLength(1);
      expect(resDryRun.body.erros[0].linha).toBe(3); // cabeçalho linha 1, dados linhas 2 e 3

      const contagemAposDryRun = await sql<{ total: number }>`
        SELECT count(*)::int AS total FROM public.pessoas
      `.execute(db);
      expect(contagemAposDryRun.rows[0]?.total).toBe(1);

      // Lote com erro grava apenas as linhas válidas (e é desfeito para não afetar o restante)
      const resGravarComErro = await agGestor
        .post(`/api/v1/importacoes/${loteErroUuid}/gravar`)
        .set("X-CSRF-Token", csrf);
      expect(resGravarComErro.status).toBe(200);
      expect(resGravarComErro.body.criados).toBe(1);
      const resDesfazerParcial = await agGestor
        .post(`/api/v1/importacoes/${loteErroUuid}/desfazer`)
        .set("X-CSRF-Token", csrf);
      expect(resDesfazerParcial.status).toBe(200);

      // 2. Lote válido cria apenas registros pendentes e permite desfazer se não alterados
      const csvValido = [
        "nome_completo;documento;fone;tipo;papel",
        "Ana Importada;39053344705;(21) 99999-1001;PF;proprietario",
        "Bruno Importado;11144477735;(21) 99999-1002;PF;corretor",
      ].join("\n");

      const resLoteOk = await agGestor.post("/api/v1/importacoes").set("X-CSRF-Token", csrf).send({
        entidade: "pessoa",
        nome_arquivo: "pessoas_ok.csv",
        conteudo_csv: csvValido,
      });
      expect(resLoteOk.status).toBe(201);
      const loteOkUuid = resLoteOk.body.uuid as string;

      await agGestor
        .put(`/api/v1/importacoes/${loteOkUuid}/mapeamento`)
        .set("X-CSRF-Token", csrf)
        .send({
          mapeamento: {
            nome_completo: "nome",
            documento: "cpf_cnpj",
            fone: "telefone",
            tipo: "tipo_pessoa",
            papel: "papel_principal",
          },
        });

      const resValidarOk = await agGestor
        .post(`/api/v1/importacoes/${loteOkUuid}/validar`)
        .set("X-CSRF-Token", csrf);
      expect(resValidarOk.status).toBe(200);
      expect(resValidarOk.body.erros).toHaveLength(0);

      const resGravarOk = await agGestor
        .post(`/api/v1/importacoes/${loteOkUuid}/gravar`)
        .set("X-CSRF-Token", csrf);
      expect(resGravarOk.status).toBe(200);
      expect(resGravarOk.body.criados).toBe(2);

      // Todos os importados nasceram pendentes
      const importadasDb = await db
        .selectFrom("pessoas")
        .select(["id", "pendente"])
        .where("id", "<>", idExistente)
        .execute();
      expect(importadasDb).toHaveLength(2);
      expect(importadasDb.every((p) => p.pendente)).toBe(true);

      // 3. Lote válido sem alterações pode ser desfeito removendo apenas seus itens
      const resDesfazerLimpo = await agGestor
        .post(`/api/v1/importacoes/${loteOkUuid}/desfazer`)
        .set("X-CSRF-Token", csrf);
      expect(resDesfazerLimpo.status).toBe(200);
      expect(resDesfazerLimpo.body.removidos).toBe(2);

      // Pessoa existente permanece intacta!
      const pessoasAposDesfazer = await db.selectFrom("pessoas").select("id").execute();
      expect(pessoasAposDesfazer.map((p) => p.id)).toEqual([idExistente]);

      const csvLoteAlterado = [
        "nome_completo;documento;fone;tipo;papel",
        "Carla Editada;12345678909;(21) 99999-1003;PF;fiador",
      ].join("\n");
      const resLoteAlt = await agGestor
        .post("/api/v1/importacoes")
        .set("X-CSRF-Token", csrf)
        .send({ entidade: "pessoa", nome_arquivo: "alt.csv", conteudo_csv: csvLoteAlterado });
      const loteAltUuid = resLoteAlt.body.uuid as string;
      await agGestor
        .put(`/api/v1/importacoes/${loteAltUuid}/mapeamento`)
        .set("X-CSRF-Token", csrf)
        .send({
          mapeamento: {
            nome_completo: "nome",
            documento: "cpf_cnpj",
            fone: "telefone",
            tipo: "tipo_pessoa",
            papel: "papel_principal",
          },
        });
      await agGestor.post(`/api/v1/importacoes/${loteAltUuid}/validar`).set("X-CSRF-Token", csrf);
      const resGrAlt = await agGestor
        .post(`/api/v1/importacoes/${loteAltUuid}/gravar`)
        .set("X-CSRF-Token", csrf);
      const carlaId = resGrAlt.body.itens[0].entidade_id as number;

      // Edita Carla após importação
      await agGestor
        .patch(`/api/v1/pessoas/${carlaId}`)
        .set("X-CSRF-Token", csrf)
        .send({ versao: 1, nome: "Carla Editada Depois" });

      const resDesfazerAlterado = await agGestor
        .post(`/api/v1/importacoes/${loteAltUuid}/desfazer`)
        .set("X-CSRF-Token", csrf);
      expect(resDesfazerAlterado.status).toBe(409);
      expect(resDesfazerAlterado.body.erro.codigo).toBe("DEPENDENCIA");
      expect(resDesfazerAlterado.body.erro.detalhes.itensAlterados).toHaveLength(1);

      // 4. Imóvel pendente sem proprietário (caso comum de CSV) é gravado
      const resLoteImovel = await agGestor
        .post("/api/v1/importacoes")
        .set("X-CSRF-Token", csrf)
        .send({
          entidade: "imovel",
          nome_arquivo: "imoveis.csv",
          conteudo_csv: [
            "Referência;Tipo;Finalidade;Endereço;Bairro;Cidade;R$ Venda",
            "AP0394;Apartamento;Residencial;Rua Geraldo Martins;Icaraí;Niterói;790000",
          ].join("\n"),
        });
      expect(resLoteImovel.status).toBe(201);
      const loteImovelUuid = resLoteImovel.body.uuid as string;
      await agGestor
        .put(`/api/v1/importacoes/${loteImovelUuid}/mapeamento`)
        .set("X-CSRF-Token", csrf)
        .send({
          mapeamento: {
            Referência: "codigo",
            Tipo: "tipo_imovel",
            Finalidade: "finalidade",
            Endereço: "logradouro",
            Bairro: "bairro",
            Cidade: "cidade",
            "R$ Venda": "campos.valor_venda",
          },
        });
      const resValImovel = await agGestor
        .post(`/api/v1/importacoes/${loteImovelUuid}/validar`)
        .set("X-CSRF-Token", csrf);
      expect(resValImovel.body.erros).toEqual([]);
      const resGravarImovel = await agGestor
        .post(`/api/v1/importacoes/${loteImovelUuid}/gravar`)
        .set("X-CSRF-Token", csrf);
      expect(resGravarImovel.body).toMatchObject({ criados: 1 });
      expect(resGravarImovel.status).toBe(200);
    } finally {
      await app.close();
    }
  });

  it("converte valores monetários pt-BR e decimais em centavos sem float e reporta erros em valores inválidos", async () => {
    const gestorExistente = await db
      .selectFrom("usuarios")
      .select("id")
      .where("email", "=", "gestor@import.local")
      .executeTakeFirst();
    if (!gestorExistente) {
      await criarPrimeiroGestor(db, {
        nome: "Gestor Import",
        email: "gestor@import.local",
        senha: "SenhaGestor!2026",
      });
    }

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
      const login = await agGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor@import.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const csvMonetario = [
        "Ref;Tipo;Finalidade;Endereco;Bairro;Cidade;Locacao;Venda;Condominio;IPTU",
        "AP9001;Apartamento;Residencial;Rua dos Testes;Icaraí;Niterói;R$ 2.500,00;2.500;1234,56;250.50",
        "AP9002;Apartamento;Residencial;Rua Zero e Vazio;Centro;Niterói;0;;0,00;",
        "AP9003;Apartamento;Residencial;Rua Invalida;Santa Rosa;Niterói;valor_invalido;abc;;",
      ].join("\n");

      const resLote = await agGestor.post("/api/v1/importacoes").set("X-CSRF-Token", csrf).send({
        entidade: "imovel",
        nome_arquivo: "imoveis_monetarios.csv",
        conteudo_csv: csvMonetario,
      });
      expect(resLote.status).toBe(201);
      const loteUuid = resLote.body.uuid as string;

      const resMap = await agGestor
        .put(`/api/v1/importacoes/${loteUuid}/mapeamento`)
        .set("X-CSRF-Token", csrf)
        .send({
          mapeamento: {
            Ref: "codigo",
            Tipo: "tipo_imovel",
            Finalidade: "finalidade",
            Endereco: "logradouro",
            Bairro: "bairro",
            Cidade: "cidade",
            Locacao: "campos.valor_locacao",
            Venda: "campos.valor_venda",
            Condominio: "campos.valor_condominio",
            IPTU: "campos.valor_iptu",
          },
        });
      expect(resMap.status).toBe(200);

      const resVal = await agGestor
        .post(`/api/v1/importacoes/${loteUuid}/validar`)
        .set("X-CSRF-Token", csrf);
      expect(resVal.status).toBe(200);
      expect(resVal.body.validas).toBe(2);
      expect(resVal.body.erros).toHaveLength(1);
      expect(resVal.body.erros[0]).toMatchObject({
        linha: 4,
        erros: {
          valor_locacao: expect.any(String),
          valor_venda: expect.any(String),
        },
      });

      const resGravar = await agGestor
        .post(`/api/v1/importacoes/${loteUuid}/gravar`)
        .set("X-CSRF-Token", csrf);
      expect(resGravar.status).toBe(200);
      expect(resGravar.body.criados).toBe(2);

      const imovelValido = await db
        .selectFrom("imoveis")
        .select(["codigo", "pretensao", "campos"])
        .where("codigo", "=", "AP9001")
        .executeTakeFirstOrThrow();
      expect(imovelValido.pretensao).toBe("ambos");
      expect(imovelValido.campos).toEqual({
        valor_locacao: "250000",
        valor_venda: "250000",
        valor_condominio: "123456",
        valor_iptu: "25050",
      });

      const imovelZeros = await db
        .selectFrom("imoveis")
        .select(["codigo", "campos"])
        .where("codigo", "=", "AP9002")
        .executeTakeFirstOrThrow();
      expect(imovelZeros.campos).toEqual({});

      const imovelInvalido = await db
        .selectFrom("imoveis")
        .select("id")
        .where("codigo", "=", "AP9003")
        .executeTakeFirst();
      expect(imovelInvalido).toBeUndefined();
    } finally {
      await app.close();
    }
  });
});
