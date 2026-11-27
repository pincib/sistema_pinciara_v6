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
import { RELOGIO_TOKEN } from "../../src/shared-kernel/relogio.js";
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

describe("6.4 — Rodízio e SLA de 1 hora com relógio injetado", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("ignora inativos e pendentes, não move lead com contato e redistribui após 1h de forma determinística", async () => {
    let agoraAtual = new Date("2026-11-18T10:00:00.000Z");

    await criarPrimeiroGestor(db, {
      nome: "Gestor SLA",
      email: "gestor@sla.local",
      senha: "SenhaGestor!2026",
    });

    const hashInativo = await hashSenha("SenhaInat!2026");
    const usrInativo = await db
      .insertInto("usuarios")
      .values({
        nome: "Corretor Inativo User",
        email: "inativo@sla.local",
        telefone: null,
        perfil: "comercial",
        senha_hash: hashInativo,
        ativo: false,
        trocar_senha: false,
        cor_tema: null,
        deletado_em: null,
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(BANCO_KYSELY)
      .useValue(db)
      .overrideProvider(RELOGIO_TOKEN)
      .useValue({ agora: () => new Date(agoraAtual.getTime()) })
      .compile();

    const app = modulo.createNestApplication();
    configurarAplicacaoNest(app);
    await app.init();

    try {
      const srv = app.getHttpServer();
      const ag = request.agent(srv);
      const login = await ag
        .post("/api/v1/auth/login")
        .send({ email: "gestor@sla.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const prop = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Prop SLA",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0040",
        papel_principal: "proprietario",
      });
      const cor1 = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Corretor Elegível 1",
        cpf_cnpj: "39053344705",
        telefone: "(21) 99999-0041",
        papel_principal: "corretor",
      });
      const cor2 = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Corretor Elegível 2",
        cpf_cnpj: "11144477735",
        telefone: "(21) 99999-0042",
        papel_principal: "corretor",
      });
      const cor3 = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Corretor Usuário Inativo",
        cpf_cnpj: "12345678909",
        telefone: "(21) 99999-0043",
        papel_principal: "corretor",
      });
      expect(cor3.status).toBe(201);
      // Vincula cor3 ao usuário inativo
      await db
        .updateTable("pessoa_corretor")
        .set({ usuario_id: usrInativo.id })
        .where("pessoa_id", "=", cor3.body.id)
        .execute();

      const cor4 = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Corretor Pendente Config",
        papel_principal: "corretor",
        pendente: true,
      });

      const imov = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua SLA",
          numero: "10",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: prop.body.id, cota_pb: 10000 }],
        });
      const listas = await ag.get("/api/v1/listas/portais_origem");
      const portalId = listas.body.dados[0].id as number;

      // Cria lead sem contato (L1) e lead com contato (L2) para cor1 às 10:00:00Z
      const l1Res = await ag
        .post("/api/v1/leads")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_registro: "lead",
          nome: "Lead Sem Contato",
          telefone: "(21) 98888-4001",
          portal_origem_id: portalId,
          corretor_id: cor1.body.id,
          imoveis: [{ imovel_id: imov.body.id, prioridade: 1, interesse: "alto" }],
        });
      const l1Id = l1Res.body.id as number;
      expect(l1Res.body.data_limite_sla).toBe("2026-11-18T11:00:00.000Z");

      const l2Res = await ag
        .post("/api/v1/leads")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_registro: "lead",
          nome: "Lead Com Contato",
          telefone: "(21) 98888-4002",
          portal_origem_id: portalId,
          corretor_id: cor1.body.id,
          imoveis: [{ imovel_id: imov.body.id, prioridade: 1, interesse: "alto" }],
        });
      const l2Id = l2Res.body.id as number;

      agoraAtual = new Date("2026-11-18T10:15:00.000Z");
      await ag
        .post(`/api/v1/leads/${l2Id}/interacoes`)
        .set("X-CSRF-Token", csrf)
        .send({ canal: "telefone", direcao: "realizada", resultado: "Atendeu" });

      // Às 10:59:59 ainda não estourou
      agoraAtual = new Date("2026-11-18T10:59:59.000Z");
      const antes = await ag.post("/api/v1/comercial/sla/processar").set("X-CSRF-Token", csrf);
      expect(antes.status).toBe(200);
      expect(antes.body.reatribuidos).toBe(0);

      // Às 11:00:01 L1 estoura e vai para cor2 (cor3 inativo e cor4 pendente ignorados); L2 permanece em cor1
      agoraAtual = new Date("2026-11-18T11:00:01.000Z");
      const estourou = await ag.post("/api/v1/comercial/sla/processar").set("X-CSRF-Token", csrf);
      expect(estourou.status).toBe(200);
      expect(estourou.body.reatribuidos).toBe(1);

      const l1Depois = await ag.get(`/api/v1/leads/${l1Id}`);
      expect(l1Depois.body.corretor_id).toBe(cor2.body.id);
      expect(l1Depois.body.status_sla).toBe("pendente");
      expect(l1Depois.body.data_limite_sla).toBe("2026-11-18T12:00:01.000Z");
      expect(l1Depois.body.reatribuicoes[0].origem).toBe("sla");

      const l2Depois = await ag.get(`/api/v1/leads/${l2Id}`);
      expect(l2Depois.body.corretor_id).toBe(cor1.body.id);

      // Às 12:00:02 processar SLA redistribui novamente e GET /comercial/rodizio retorna fila, inativos e aguardando 1º contato
      agoraAtual = new Date("2026-11-18T12:00:02.000Z");
      const estourou2 = await ag.post("/api/v1/comercial/sla/processar").set("X-CSRF-Token", csrf);
      expect(estourou2.status).toBe(200);
      expect(estourou2.body.reatribuidos).toBe(1);

      const telaRodizio = await ag.get("/api/v1/comercial/rodizio");
      expect(telaRodizio.status).toBe(200);
      expect(telaRodizio.body.regra.horas_primeiro_contato).toBe(1);
      expect(
        telaRodizio.body.fila.map((c: { corretor_id: number }) => c.corretor_id),
      ).not.toContain(cor3.body.id);
      expect(
        telaRodizio.body.fila.map((c: { corretor_id: number }) => c.corretor_id),
      ).not.toContain(cor4.body.id);
      expect(telaRodizio.body.inativos.map((c: { corretor_id: number }) => c.corretor_id)).toEqual(
        expect.arrayContaining([cor3.body.id, cor4.body.id]),
      );

      const l1Final = await ag.get(`/api/v1/leads/${l1Id}`);
      expect(l1Final.body.corretor_id).toBe(cor1.body.id);
      expect(l1Final.body.data_limite_sla).toBe("2026-11-18T13:00:02.000Z");
    } finally {
      await app.close();
    }
  });
});
