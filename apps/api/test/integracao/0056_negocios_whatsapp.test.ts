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

describe("9.2 — WhatsApp do proprietário, DDI/DDD editáveis, registro de contato e modelo bimestral", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("gera link wa.me com DDI/DDD editáveis, versiona/restaura modelo e cria negocios_contatos sem mover cartão", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor WA Neg",
      email: "gestor@waneg.local",
      senha: "SenhaGestor!2026",
    });

    const hashAdm = await hashSenha("SenhaAdm!2026");
    await db
      .insertInto("usuarios")
      .values({
        nome: "Adm WA Neg",
        email: "adm@waneg.local",
        telefone: null,
        perfil: "administrativo",
        senha_hash: hashAdm,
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
      const agGestor = request.agent(srv);
      const agAdm = request.agent(srv);

      const lgG = await agGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor@waneg.local", senha: "SenhaGestor!2026" });
      const csrfG = lgG.body.csrf as string;

      // Concede negocios.ler e negocios.escrever (sem gerenciar) ao perfil administrativo
      await agGestor
        .put("/api/v1/perfis/matriz")
        .set("X-CSRF-Token", csrfG)
        .send({
          itens: [
            { perfil: "administrativo", modulo: "negocios", acao: "ler", permitido: true },
            { perfil: "administrativo", modulo: "negocios", acao: "escrever", permitido: true },
          ],
        });

      const lgAdm = await agAdm
        .post("/api/v1/auth/login")
        .send({ email: "adm@waneg.local", senha: "SenhaAdm!2026" });
      const csrfAdm = lgAdm.body.csrf as string;

      // Proprietário + imóvel ativo + abertura de ciclo
      const prop = await agGestor.post("/api/v1/pessoas").set("X-CSRF-Token", csrfG).send({
        tipo_pessoa: "PF",
        nome: "Maria Silva",
        cpf_cnpj: "52998224725",
        telefone: "(21) 98888-4455",
        papel_principal: "proprietario",
      });
      await agGestor
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrfG)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Icaraí",
          numero: "120",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: prop.body.id, cota_pb: 10000 }],
        });
      const cicloRes = await agGestor
        .post("/api/v1/negocios/atualizacao/ciclos")
        .set("X-CSRF-Token", csrfG)
        .send({});
      expect(cicloRes.status).toBe(201);

      // 1. Modelo atualização bimestral: leitura e proteção de gerenciar no PUT
      const modInicial = await agAdm.get("/api/v1/negocios/modelos/atualizacao-bimestral");
      expect(modInicial.status).toBe(200);
      expect(modInicial.body.versao).toBe(1);
      expect(modInicial.body.chave).toBe("atualizacao_bimestral");

      const putSemPerm = await agAdm
        .put("/api/v1/negocios/modelos/atualizacao-bimestral")
        .set("X-CSRF-Token", csrfAdm)
        .send({ texto: "Sem permissão" });
      expect(putSemPerm.status).toBe(403);

      const putGestor = await agGestor
        .put("/api/v1/negocios/modelos/atualizacao-bimestral")
        .set("X-CSRF-Token", csrfG)
        .send({ texto: "Oi {{nome}}, seu imóvel ainda está disponível?" });
      expect(putGestor.status).toBe(200);
      expect(putGestor.body.versao).toBe(2);
      expect(putGestor.body.autor_id).toBeGreaterThan(0);

      // 2. Link wa.me com DDI/DDD editáveis e texto codificado
      const waPadrao = await agAdm.get(
        `/api/v1/negocios/atualizacao/proprietarios/${prop.body.id}/whatsapp`,
      );
      expect(waPadrao.status).toBe(200);
      expect(waPadrao.body.telefone_wa).toBe("5521988884455");
      expect(waPadrao.body.mensagem).toBe("Oi Maria Silva, seu imóvel ainda está disponível?");
      expect(waPadrao.body.url).toBe(
        `https://wa.me/5521988884455?text=${encodeURIComponent(
          "Oi Maria Silva, seu imóvel ainda está disponível?",
        )}`,
      );

      // DDD/DDI editáveis na consulta
      const waEditado = await agAdm
        .get(`/api/v1/negocios/atualizacao/proprietarios/${prop.body.id}/whatsapp`)
        .query({ ddd: "11", ddi: "55" });
      expect(waEditado.status).toBe(200);
      expect(waEditado.body.telefone_wa).toBe("5511988884455");

      // Restaura modelo original
      const modRestaurado = await agGestor
        .put("/api/v1/negocios/modelos/atualizacao-bimestral")
        .set("X-CSRF-Token", csrfG)
        .send({ restaurar_original: true });
      expect(modRestaurado.status).toBe(200);
      expect(modRestaurado.body.versao).toBe(3);
      expect(modRestaurado.body.texto).toBe(modInicial.body.texto_original);

      // 3. Registro de contato WhatsApp: grava negocios_contatos e NÃO move o cartão sozinho
      const regRes = await agAdm
        .post(`/api/v1/negocios/atualizacao/proprietarios/${prop.body.id}/whatsapp/registro`)
        .set("X-CSRF-Token", csrfAdm)
        .send({});
      expect(regRes.status).toBe(201);
      expect(regRes.body.contato.canal).toBe("whatsapp");
      expect(regRes.body.sugestao_mover).toMatchObject({
        coluna_sugerida: "contatado",
        versao_atual: 1,
      });

      const contatosBanco = await db.selectFrom("negocios_contatos").selectAll().execute();
      expect(contatosBanco).toHaveLength(1);
      expect(contatosBanco[0]?.canal).toBe("whatsapp");

      // Cartão permanece em "atualizar" com versão 1
      const quadro = await agAdm.get("/api/v1/negocios/atualizacao/quadro");
      expect(quadro.status).toBe(200);
      expect(quadro.body.colunas.atualizar).toHaveLength(1);
      expect(quadro.body.colunas.contatado).toHaveLength(0);
      expect(quadro.body.colunas.atualizar[0].versao).toBe(1);
    } finally {
      await app.close();
    }
  });
});
