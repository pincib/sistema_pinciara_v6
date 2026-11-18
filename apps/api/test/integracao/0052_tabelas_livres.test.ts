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

describe("8.4 — Tabelas livres (esquema tipado, remoção preserva dados, prévia/gravação CSV sem float)", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("preserva dados ao remover coluna do esquema, valida prévia CSV sem gravar e importa dinheiro como centavos sem float", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Tabelas",
      email: "gestor@tabelas.local",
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
        .send({ email: "gestor@tabelas.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      // 1. Criar tabela com colunas tipadas
      const tab = await ag
        .post("/api/v1/tabelas-livres")
        .set("X-CSRF-Token", csrf)
        .send({
          nome: "Planilha Chaves e Despesas Extras",
          esquema: [
            { id: "unidade", nome: "Unidade", tipo: "texto" },
            { id: "valor", nome: "Valor", tipo: "dinheiro" },
            { id: "qtd", nome: "Quantidade", tipo: "inteiro" },
            { id: "ativo", nome: "Ativo", tipo: "booleano" },
            { id: "data_ref", nome: "Data", tipo: "data" },
            { id: "status", nome: "Status", tipo: "selecao", opcoes: ["ok", "pendente"] },
          ],
        });
      expect(tab.status).toBe(201);
      const tabelaId = tab.body.id as number;

      // 2. Inserir linha e depois remover coluna "qtd" do esquema -> dado preservado na linha e marcada como removida
      const l1 = await ag
        .post(`/api/v1/tabelas-livres/${tabelaId}/linhas`)
        .set("X-CSRF-Token", csrf)
        .send({
          dados: {
            unidade: "Apto 101",
            valor: "25000",
            qtd: 42,
            ativo: true,
            data_ref: "2026-11-18",
            status: "ok",
          },
        });
      expect(l1.status).toBe(201);

      const putEsq = await ag
        .put(`/api/v1/tabelas-livres/${tabelaId}/esquema`)
        .set("X-CSRF-Token", csrf)
        .send({
          esquema: [
            { id: "unidade", nome: "Unidade", tipo: "texto" },
            { id: "valor", nome: "Valor", tipo: "dinheiro" },
            { id: "ativo", nome: "Ativo", tipo: "booleano" },
            { id: "data_ref", nome: "Data", tipo: "data" },
            { id: "status", nome: "Status", tipo: "selecao", opcoes: ["ok", "pendente"] },
          ],
        });
      expect(putEsq.status).toBe(200);
      expect(putEsq.body.colunas_removidas.map((c: { id: string }) => c.id)).toContain("qtd");

      const linhasAposRem = await ag.get(`/api/v1/tabelas-livres/${tabelaId}/linhas`);
      expect(linhasAposRem.status).toBe(200);
      expect(linhasAposRem.body.dados[0].dados.qtd).toBe(42);

      // 3. Prévia CSV lista rejeições sem gravar e converte "1.500,50" -> "150050"
      const csvConteudo = [
        "Unidade;Valor;Ativo;Data;Status",
        "Apto 202;1.500,50;sim;2026-11-20;ok",
        "Apto Erro;valor_ruim;nao;2026-11-20;invalido",
      ].join("\n");

      const previa = await ag
        .post(`/api/v1/tabelas-livres/${tabelaId}/importacao/previa`)
        .set("X-CSRF-Token", csrf)
        .send({ conteudo_csv: csvConteudo });
      expect(previa.status).toBe(200);
      expect(previa.body.validas).toBe(1);
      expect(previa.body.rejeicoes).toHaveLength(1);
      expect(previa.body.previa_linhas[0].valor).toBe("150050");

      const linhasAntesGravar = await ag.get(`/api/v1/tabelas-livres/${tabelaId}/linhas`);
      expect(linhasAntesGravar.body.dados).toHaveLength(1);

      // 4. Gravar grava apenas linha válida mantendo dinheiro em centavos string (sem float)
      const gravar = await ag
        .post(`/api/v1/tabelas-livres/${tabelaId}/importacao/gravar`)
        .set("X-CSRF-Token", csrf)
        .send({ conteudo_csv: csvConteudo });
      expect(gravar.status).toBe(200);
      expect(gravar.body.gravadas).toBe(1);

      const linhasFinais = await ag.get(`/api/v1/tabelas-livres/${tabelaId}/linhas`);
      expect(linhasFinais.body.dados).toHaveLength(2);
      const importada = linhasFinais.body.dados.find(
        (l: { dados: Record<string, unknown> }) => l.dados.unidade === "Apto 202",
      );
      expect(importada.dados.valor).toBe("150050");
      expect(typeof importada.dados.valor).toBe("string");

      // 5. Exportação CSV RFC 4180 com ';' e valores com vírgula
      const exp = await ag.get(`/api/v1/tabelas-livres/${tabelaId}/exportacao.csv`);
      expect(exp.status).toBe(200);
      expect(exp.text).toContain(";");
      expect(exp.text).toContain("1500,50");
      expect(exp.text).toContain("250,00");
    } finally {
      await app.close();
    }
  });
});
