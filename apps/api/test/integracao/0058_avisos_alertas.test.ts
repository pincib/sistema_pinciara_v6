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

describe("9.4 — Avisos (sino), preferências, isolamento entre usuários e job alertas-vencimento", () => {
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

  it("gera alertas idempotentes sem duplicar, isola por usuário, atualiza contador e persiste preferências de sino", async () => {
    process.env.CRON_SECRET = "segredo-cron-teste-9-4";
    const agoraFixo = new Date("2026-11-10T12:00:00.000Z");

    await criarPrimeiroGestor(db, {
      nome: "Gestor Avisos",
      email: "gestor@avisos.local",
      senha: "SenhaGestor!2026",
    });

    const hashOutro = await hashSenha("SenhaOutro!2026");
    await db
      .insertInto("usuarios")
      .values({
        nome: "Financeiro Avisos",
        email: "fin@avisos.local",
        telefone: null,
        perfil: "financeiro",
        senha_hash: hashOutro,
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
      .overrideProvider(RELOGIO_TOKEN)
      .useValue({ agora: () => new Date(agoraFixo.getTime()) })
      .compile();

    const app = modulo.createNestApplication();
    configurarAplicacaoNest(app);
    await app.init();

    try {
      const srv = app.getHttpServer();
      const agGestor = request.agent(srv);
      const agFin = request.agent(srv);

      const lgG = await agGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor@avisos.local", senha: "SenhaGestor!2026" });
      const csrfG = lgG.body.csrf as string;

      const lgF = await agFin
        .post("/api/v1/auth/login")
        .send({ email: "fin@avisos.local", senha: "SenhaOutro!2026" });
      const csrfF = lgF.body.csrf as string;

      // Sem segredo de cron -> 401
      const semSegredo = await request(srv).post("/api/v1/jobs/alertas-vencimento");
      expect(semSegredo.status).toBe(401);

      // Semeia entidades geradoras de alerta: seguro D+20, tributo D+3, contrato D+20, ciclo bimestral, pendente
      const prop = await agGestor.post("/api/v1/pessoas").set("X-CSRF-Token", csrfG).send({
        tipo_pessoa: "PF",
        nome: "Prop Avisos",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-1401",
        papel_principal: "proprietario",
      });
      const imov = await agGestor
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrfG)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Avisos",
          numero: "10",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: prop.body.id, cota_pb: 10000 }],
        });
      const listas = await agGestor.get("/api/v1/listas/portais_origem");
      const portalId = listas.body.dados[0].id as number;
      const inq = await agGestor
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrfG)
        .send({
          tipo_pessoa: "PF",
          nome: "Inq Avisos",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-1402",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imov.body.id, portal_origem_id: portalId },
        });
      const ct = await agGestor
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrfG)
        .send({
          imovel_id: imov.body.id,
          tipo_locacao: "residencial",
          inicio: "2025-12-01",
          fim: "2026-11-30",
          aluguel_centavos: "120000",
          taxa_adm_pb: 1000,
          dia_vencimento: 12,
          indice_reajuste: "IPCA",
          multa_rescisao_meses: 3,
          inquilinos: [{ pessoa_id: inq.body.id, cota_pb: 10000 }],
        });
      await agGestor
        .post(`/api/v1/contratos/${ct.body.id}/ativar`)
        .set("X-CSRF-Token", csrfG)
        .send({});

      await agGestor.post("/api/v1/seguros").set("X-CSRF-Token", csrfG).send({
        imovel_id: imov.body.id,
        contrato_id: ct.body.id,
        seguradora: "Porto",
        apolice: "AP-AV-01",
        vigencia_inicio: "2025-11-30",
        vigencia_fim: "2026-11-30",
        cobertura_centavos: "5000000",
        premio_centavos: "40000",
      });

      await agGestor.post("/api/v1/tributos").set("X-CSRF-Token", csrfG).send({
        imovel_id: imov.body.id,
        tipo: "iptu",
        exercicio: 2026,
        numero_cota: 1,
        competencia: "2026-11",
        valor_centavos: "35000",
        vencimento: "2026-11-13",
      });

      await agGestor
        .post("/api/v1/negocios/atualizacao/ciclos")
        .set("X-CSRF-Token", csrfG)
        .send({});

      // Execução 1 do job
      const job1 = await request(srv)
        .post("/api/v1/jobs/alertas-vencimento")
        .set("Authorization", "Bearer segredo-cron-teste-9-4");
      expect(job1.status).toBe(201);
      expect(job1.body.inseridos).toBeGreaterThanOrEqual(4);

      const contGestor1 = await agGestor.get("/api/v1/avisos/contador");
      expect(contGestor1.status).toBe(200);
      expect(contGestor1.body.nao_lidos).toBeGreaterThanOrEqual(4);

      const listaGestor = await agGestor.get("/api/v1/avisos").query({ lido: "false" });
      expect(listaGestor.status).toBe(200);
      expect(listaGestor.body.dados).toHaveLength(contGestor1.body.nao_lidos);

      // Execução 2 do job -> NÃO duplica avisos!
      const job2 = await request(srv)
        .post("/api/v1/jobs/alertas-vencimento")
        .set("Authorization", "Bearer segredo-cron-teste-9-4");
      expect(job2.status).toBe(201);
      expect(job2.body.inseridos).toBe(0);

      const contGestor2 = await agGestor.get("/api/v1/avisos/contador");
      expect(contGestor2.body.nao_lidos).toBe(contGestor1.body.nao_lidos);

      // Isolamento entre usuários: financeiro NÃO recebe aviso de contrato nem pode ler/marcar aviso do gestor
      const avisoSoGestor = listaGestor.body.dados.find(
        (a: { tipo: string }) => a.tipo === "ciclo_bimestral",
      );
      expect(avisoSoGestor).toBeDefined();

      const listaFin = await agFin.get("/api/v1/avisos");
      expect(listaFin.status).toBe(200);
      expect(listaFin.body.dados.some((a: { id: number }) => a.id === avisoSoGestor.id)).toBe(
        false,
      );

      const idorMarcar = await agFin
        .post(`/api/v1/avisos/${avisoSoGestor.id}/lido`)
        .set("X-CSRF-Token", csrfF);
      expect(idorMarcar.status).toBe(404);

      // Marcar 1 como lido decrementa contador corretamente e respeita filtro ?lido=
      const marcarUm = await agGestor
        .post(`/api/v1/avisos/${avisoSoGestor.id}/lido`)
        .set("X-CSRF-Token", csrfG);
      expect(marcarUm.status).toBe(201);
      expect(marcarUm.body.lido_em).toBeTruthy();

      const contDepoisUm = await agGestor.get("/api/v1/avisos/contador");
      expect(contDepoisUm.body.nao_lidos).toBe(contGestor1.body.nao_lidos - 1);

      const lidosGestor = await agGestor.get("/api/v1/avisos").query({ lido: "true" });
      expect(lidosGestor.body.dados).toHaveLength(1);
      expect(lidosGestor.body.dados[0].id).toBe(avisoSoGestor.id);

      // Marcar todos como lidos -> zera contador
      const marcarTodos = await agGestor.post("/api/v1/avisos/lidos").set("X-CSRF-Token", csrfG);
      expect(marcarTodos.status).toBe(201);
      const contFinal = await agGestor.get("/api/v1/avisos/contador");
      expect(contFinal.body.nao_lidos).toBe(0);

      // Preferências (somente sino; e-mail fora desta versão)
      const pref1 = await agFin.get("/api/v1/avisos/preferencias");
      expect(pref1.status).toBe(200);
      expect(pref1.body.sino).toBe(true);
      expect(pref1.body.email).toBeUndefined();

      const pref2 = await agFin
        .put("/api/v1/avisos/preferencias")
        .set("X-CSRF-Token", csrfF)
        .send({ sino: false });
      expect(pref2.status).toBe(200);
      expect(pref2.body.sino).toBe(false);
    } finally {
      await app.close();
    }
  });
});
