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

function carregarEnvRaiz(): void {
  const caminhoEnv = resolve(process.cwd(), "../../.env");
  const caminhoEnvAtual = resolve(process.cwd(), ".env");
  const alvo = existsSync(caminhoEnv) ? caminhoEnv : caminhoEnvAtual;
  if (existsSync(alvo) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(alvo);
  }
}

carregarEnvRaiz();

describe("9.1 — Atualização bimestral de proprietários (ciclos, quadro, retirado e cron idempotente)", () => {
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

  it("abre ciclo via job idempotente, aplica conflito 409, valida retirado/contrato ativo e reativa imóveis um a um", async () => {
    process.env.CRON_SECRET = "segredo-cron-teste-9-1";
    let agoraAtual = new Date("2026-10-01T12:00:00.000Z");

    await criarPrimeiroGestor(db, {
      nome: "Gestor Negocios",
      email: "gestor@neg.local",
      senha: "SenhaGestor!2026",
    });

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

      const lg = await ag
        .post("/api/v1/auth/login")
        .send({ email: "gestor@neg.local", senha: "SenhaGestor!2026" });
      const csrf = lg.body.csrf as string;

      // Proprietário A (1 imóvel livre + 1 imóvel com contrato ativo)
      const propA = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Prop A Com Contrato",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-1901",
        papel_principal: "proprietario",
      });
      const imovALivre = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua A1",
          numero: "10",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: propA.body.id, cota_pb: 10000 }],
        });
      const imovALocado = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "casa",
          logradouro: "Rua A2",
          numero: "20",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: propA.body.id, cota_pb: 10000 }],
        });

      const listas = await ag.get("/api/v1/listas/portais_origem");
      const portalId = listas.body.dados[0].id as number;
      const inq = await ag
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "Inquilino A",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-1902",
          papel_principal: "inquilino",
          dados_inquilino: {
            imovel_referencia_id: imovALocado.body.id,
            portal_origem_id: portalId,
          },
        });
      const ct = await ag
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovALocado.body.id,
          tipo_locacao: "residencial",
          inicio: "2026-10-01",
          fim: "2027-09-30",
          aluguel_centavos: "150000",
          taxa_adm_pb: 1000,
          dia_vencimento: 5,
          indice_reajuste: "IPCA",
          multa_rescisao_meses: 3,
          inquilinos: [{ pessoa_id: inq.body.id, cota_pb: 10000 }],
        });
      await ag.post(`/api/v1/contratos/${ct.body.id}/ativar`).set("X-CSRF-Token", csrf).send({});

      // Proprietário B (2 imóveis sem contrato)
      const propB = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Prop B Livre",
        cpf_cnpj: "11144477735",
        telefone: "(21) 99999-1903",
        papel_principal: "proprietario",
      });
      const imovB1 = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua B1",
          numero: "30",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: propB.body.id, cota_pb: 10000 }],
        });
      const imovB2 = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua B2",
          numero: "40",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "venda",
          finalidade: "residencial",
          local_chaves: "Portaria",
          proprietarios: [{ pessoa_id: propB.body.id, cota_pb: 10000 }],
        });

      // Sem segredo de cron -> 401
      const cronSemSegredo = await request(srv).post("/api/v1/jobs/ciclo-bimestral");
      expect(cronSemSegredo.status).toBe(401);

      // Quadro inicial antes de qualquer ciclo
      const qInicial = await ag.get("/api/v1/negocios/atualizacao/quadro");
      expect(qInicial.status).toBe(200);
      expect(qInicial.body.ciclo).toBeNull();

      // Cron abre o primeiro ciclo (padrão 60 dias)
      const job1 = await request(srv)
        .post("/api/v1/jobs/ciclo-bimestral")
        .set("Authorization", "Bearer segredo-cron-teste-9-1");
      expect(job1.status).toBe(201);
      expect(job1.body.novo_ciclo_aberto).toBe(true);
      expect(job1.body.duracao_dias).toBe(60);
      const ciclo1Id = job1.body.ciclo_id as number;

      const q1 = await ag.get("/api/v1/negocios/atualizacao/quadro");
      expect(q1.status).toBe(200);
      expect(q1.body.ciclo.id).toBe(ciclo1Id);
      expect(q1.body.colunas.atualizar).toHaveLength(2);
      const cartaoA = q1.body.colunas.atualizar.find(
        (c: { proprietario_pessoa_id: number }) => c.proprietario_pessoa_id === propA.body.id,
      );
      const cartaoB = q1.body.colunas.atualizar.find(
        (c: { proprietario_pessoa_id: number }) => c.proprietario_pessoa_id === propB.body.id,
      );
      expect(cartaoA).toBeDefined();
      expect(cartaoB).toBeDefined();
      expect(cartaoA.etiqueta).toBeNull();

      // Etiqueta visual por proprietário: grava, aparece no quadro, valida e remove
      const urlEtiqueta = `/api/v1/negocios/atualizacao/proprietarios/${propA.body.id}/etiqueta`;
      const etq = await ag
        .put(urlEtiqueta)
        .set("X-CSRF-Token", csrf)
        .send({ cor: "vermelho", texto: "Ligar" });
      expect(etq.status).toBe(200);
      const qEtq = await ag.get("/api/v1/negocios/atualizacao/quadro");
      expect(
        qEtq.body.colunas.atualizar.find(
          (c: { proprietario_pessoa_id: number }) => c.proprietario_pessoa_id === propA.body.id,
        ).etiqueta,
      ).toEqual({ cor: "vermelho", texto: "Ligar" });
      const etqInvalida = await ag
        .put(urlEtiqueta)
        .set("X-CSRF-Token", csrf)
        .send({ cor: "rosa", texto: "x" });
      expect(etqInvalida.status).toBe(400);
      const etqRemovida = await ag.put(urlEtiqueta).set("X-CSRF-Token", csrf).send({ cor: null });
      expect(etqRemovida.body.etiqueta).toBeNull();

      // Mover A -> contatado -> conflito 409 com versão antiga
      const movACont = await ag
        .post(`/api/v1/negocios/atualizacao/cartoes/${cartaoA.id}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({ coluna: "contatado", versao: cartaoA.versao });
      expect(movACont.status).toBe(201);
      expect(movACont.body.versao).toBe(2);

      const conflito = await ag
        .post(`/api/v1/negocios/atualizacao/cartoes/${cartaoA.id}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({ coluna: "atualizado", versao: 1 });
      expect(conflito.status).toBe(409);
      expect(conflito.body.erro.codigo).toBe("CONFLITO_VERSAO");

      // Idempotência: job antes dos 60 dias não abre ciclo novo nem reseta cartões
      const jobRep = await request(srv)
        .post("/api/v1/jobs/ciclo-bimestral")
        .set("Authorization", "Bearer segredo-cron-teste-9-1");
      expect(jobRep.status).toBe(201);
      expect(jobRep.body.novo_ciclo_aberto).toBe(false);
      expect(jobRep.body.ciclo_id).toBe(ciclo1Id);

      // Mover A para retirado sem confirmado -> 422
      const retSemConf = await ag
        .post(`/api/v1/negocios/atualizacao/cartoes/${cartaoA.id}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({ coluna: "retirado", versao: 2 });
      expect(retSemConf.status).toBe(422);

      // Mover A para retirado com contrato ativo -> 422 IMOVEL_COM_CONTRATO_ATIVO sem inativar o outro imóvel livre
      const retComContrato = await ag
        .post(`/api/v1/negocios/atualizacao/cartoes/${cartaoA.id}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({ coluna: "retirado", versao: 2, confirmado: true });
      expect(retComContrato.status).toBe(422);
      expect(retComContrato.body.erro.mensagem).toContain("IMOVEL_COM_CONTRATO_ATIVO");
      const imovALivreDepois = await ag.get(`/api/v1/imoveis/${imovALivre.body.id}`);
      expect(imovALivreDepois.body.ativo).toBe(true);

      // Mover B (sem contrato ativo) para retirado com confirmado -> inativa os 2 imóveis na mesma transação
      const retB = await ag
        .post(`/api/v1/negocios/atualizacao/cartoes/${cartaoB.id}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({ coluna: "retirado", versao: cartaoB.versao, confirmado: true });
      expect(retB.status).toBe(201);
      expect(retB.body.coluna).toBe("retirado");

      const checkB1 = await ag.get(`/api/v1/imoveis/${imovB1.body.id}`);
      const checkB2 = await ag.get(`/api/v1/imoveis/${imovB2.body.id}`);
      expect(checkB1.body.ativo).toBe(false);
      expect(checkB2.body.ativo).toBe(false);

      // Voltar B de retirado -> atualizar NÃO reativa imóveis sozinho
      const voltaB = await ag
        .post(`/api/v1/negocios/atualizacao/cartoes/${cartaoB.id}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({ coluna: "atualizar", versao: retB.body.versao });
      expect(voltaB.status).toBe(201);
      expect((await ag.get(`/api/v1/imoveis/${imovB1.body.id}`)).body.ativo).toBe(false);
      expect((await ag.get(`/api/v1/imoveis/${imovB2.body.id}`)).body.ativo).toBe(false);

      // Reativação um a um: reativa B1, mantém B2 inativo
      const reatB1 = await ag
        .post(`/api/v1/negocios/atualizacao/proprietarios/${propB.body.id}/reativar-imoveis`)
        .set("X-CSRF-Token", csrf)
        .send({ imovel_id: imovB1.body.id });
      expect(reatB1.status).toBe(201);
      expect((await ag.get(`/api/v1/imoveis/${imovB1.body.id}`)).body.ativo).toBe(true);
      expect((await ag.get(`/api/v1/imoveis/${imovB2.body.id}`)).body.ativo).toBe(false);

      // Alterar duração para 45 dias e avançar relógio em 45 dias -> job abre ciclo 2 e volta todos para atualizar
      const patchCiclo = await ag
        .patch("/api/v1/negocios/atualizacao/ciclo")
        .set("X-CSRF-Token", csrf)
        .send({ duracao_dias: 45 });
      expect(patchCiclo.status).toBe(200);
      expect(patchCiclo.body.duracao_dias).toBe(45);

      agoraAtual = new Date("2026-11-16T12:00:00.000Z"); // +46 dias > 45 dias (sessão de 12h expirou)
      const job2 = await request(srv)
        .post("/api/v1/jobs/ciclo-bimestral")
        .set("Authorization", "Bearer segredo-cron-teste-9-1");
      expect(job2.status).toBe(201);
      expect(job2.body.novo_ciclo_aberto).toBe(true);
      expect(job2.body.ciclo_id).not.toBe(ciclo1Id);
      expect(job2.body.duracao_dias).toBe(45);

      await ag
        .post("/api/v1/auth/login")
        .send({ email: "gestor@neg.local", senha: "SenhaGestor!2026" });

      const q2 = await ag.get("/api/v1/negocios/atualizacao/quadro");
      expect(q2.status).toBe(200);
      expect(q2.body.colunas.atualizar).toHaveLength(2);
      expect(q2.body.colunas.contatado).toHaveLength(0);

      const hist = await ag.get("/api/v1/negocios/atualizacao/ciclo");
      expect(hist.status).toBe(200);
      expect(hist.body.atual.id).toBe(job2.body.ciclo_id);
      expect(hist.body.historico).toHaveLength(1);
      expect(hist.body.historico[0].estado).toBe("encerrado");
    } finally {
      await app.close();
    }
  });
});
