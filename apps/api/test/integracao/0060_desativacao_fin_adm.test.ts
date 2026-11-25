import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { ModulosRegistryService } from "../../src/nucleo/modulos.registry.js";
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

describe("Desativação Financeiro e Administrativo — estado padrão pós-migração, guards e jobs", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("inicia com financeiro, conciliacao, contratos, operacoes e ajuda inativos (404), sem alertas de fin/adm, e permite reativar na ordem de dependências", async () => {
    process.env.CRON_SECRET = "segredo-cron-desativacao";

    await criarPrimeiroGestor(db, {
      nome: "Gestor Desativacao",
      email: "gestor@desat.local",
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
        .send({ email: "gestor@desat.local", senha: "SenhaGestor!2026" });
      expect(login.status).toBe(200);
      const csrf = login.body.csrf as string;

      const modulosSessao = login.body.modulos as string[];
      for (const desligado of ["financeiro", "conciliacao", "contratos", "operacoes", "ajuda"]) {
        expect(modulosSessao).not.toContain(desligado);
      }
      for (const ativo of [
        "nucleo",
        "cadastros",
        "comercial",
        "produtividade",
        "negocios",
        "indicadores",
      ]) {
        expect(modulosSessao).toContain(ativo);
      }

      // Rotas de cada módulo desligado respondem 404 NAO_ENCONTRADO
      const rotasDesligadas = [
        "/api/v1/financeiro/cobrancas",
        "/api/v1/conciliacao/arquivos",
        "/api/v1/contratos",
        "/api/v1/manutencoes",
        "/api/v1/seguros",
        "/api/v1/tributos",
        "/api/v1/ajuda/guia",
        "/api/v1/exportacoes/cobrancas?formato=csv",
        "/api/v1/exportacoes/contratos?formato=csv",
        "/api/v1/exportacoes/manutencoes?formato=csv",
        "/api/v1/indicadores/financeiro",
      ];
      for (const rota of rotasDesligadas) {
        const res = await ag.get(rota);
        expect(res.status, `GET ${rota} deve ser 404`).toBe(404);
      }

      // Indicadores Início e Administrativo não expõem dados financeiros nem consultam contratos/operações inativos
      const resInicio = await ag.get("/api/v1/indicadores/inicio");
      expect(resInicio.status).toBe(200);
      expect(resInicio.body.total.financeiro).toBeUndefined();
      expect(resInicio.body.total.comercial).toBeDefined();
      expect(resInicio.body.total.administrativo).toBeDefined();
      expect(resInicio.body.total.administrativo.contratos_ativos).toBe(0);

      const resAdm = await ag.get("/api/v1/indicadores/administrativo");
      expect(resAdm.status).toBe(200);
      expect(resAdm.body.total.contratos_ativos).toBe(0);
      expect(resAdm.body.total.seguros_a_vencer_30d).toBe(0);

      // Módulos restantes continuam 200
      for (const rotaAtiva of [
        "/api/v1/imoveis",
        "/api/v1/pessoas",
        "/api/v1/leads",
        "/api/v1/kanban/quadros",
        "/api/v1/negocios/atualizacao/quadro",
      ]) {
        const res = await ag.get(rotaAtiva);
        expect(res.status, `GET ${rotaAtiva} deve ser 200`).toBe(200);
      }

      // Job de alertas ignora tabelas de módulos desligados mesmo que haja registros legados no banco
      const prop = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Prop Legado",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-5501",
        papel_principal: "proprietario",
      });
      const imov = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Legado",
          numero: "10",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: prop.body.id, cota_pb: 10000 }],
        });
      await sql`
        INSERT INTO public.tributos_imovel (
          imovel_id, tipo, exercicio, numero_cota, competencia, valor_centavos, vencimento
        ) VALUES (${imov.body.id}, 'iptu', 2026, 1, '2026-11', 25000, CURRENT_DATE)
      `.execute(db);

      const job = await request(srv)
        .post("/api/v1/jobs/alertas-vencimento")
        .set("Authorization", "Bearer segredo-cron-desativacao");
      expect(job.status).toBe(201);

      const avisos = await ag.get("/api/v1/avisos");
      expect(avisos.status).toBe(200);
      expect(
        avisos.body.dados.some((a: { origem_chave: string }) =>
          a.origem_chave.startsWith("venc_tributo:"),
        ),
      ).toBe(false);

      // Seeds limpos por padrão: faixas IRRF demo ausentes, feriados públicos preservados
      const faixasIrrf = await db.selectFrom("irrf_faixas").select("faixa").execute();
      expect(faixasIrrf).toHaveLength(0);
      const feriados = await db.selectFrom("feriados").select("data").limit(1).execute();
      expect(feriados.length).toBeGreaterThan(0);

      // Dependências cruzadas com fin/adm desligados:
      // 1) Negócios: ciclo bimestral abre e proprietário pode ir para retirado mesmo com contrato legado na tabela
      await sql`
        WITH ct AS (
          INSERT INTO public.contratos (
            codigo, imovel_id, tipo_locacao, inicio, fim, data_base, dia_vencimento,
            aluguel_centavos, taxa_adm_pb, indice_reajuste, multa_rescisao_meses, status
          ) VALUES (
            'CT99999', ${imov.body.id}, 'residencial', '2026-01-01', '2027-01-01', '2026-01-01', 5,
            100000, 1000, 'IPCA', 3, 'ativo'
          ) RETURNING id
        )
        INSERT INTO public.contrato_inquilinos (contrato_id, pessoa_id, cota_pb, ativo)
        SELECT id, ${prop.body.id}, 10000, true FROM ct
      `.execute(db);

      const ciclo = await ag
        .post("/api/v1/negocios/atualizacao/ciclos")
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(ciclo.status).toBe(201);

      const quadroNeg = await ag.get("/api/v1/negocios/atualizacao/quadro");
      expect(quadroNeg.status).toBe(200);
      const cartaoProp = quadroNeg.body.colunas.atualizar.find(
        (c: { proprietario_pessoa_id: number }) => c.proprietario_pessoa_id === prop.body.id,
      );
      expect(cartaoProp).toBeDefined();

      const moverRetirado = await ag
        .post(`/api/v1/negocios/atualizacao/cartoes/${cartaoProp.id}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({ coluna: "retirado", versao: cartaoProp.versao, confirmado: true });
      expect(moverRetirado.status).toBe(201);

      // 2) Kanban: bloqueia vínculo com contrato_id enquanto contratos estiver inativo, mas funciona normal sem ele
      const qKanban = await ag
        .post("/api/v1/kanban/quadros")
        .set("X-CSRF-Token", csrf)
        .send({ nome: "Tarefas Comerciais", tipo: "tarefas" });
      expect(qKanban.status).toBe(201);
      const colKanban = await ag
        .post(`/api/v1/kanban/quadros/${qKanban.body.id}/colunas`)
        .set("X-CSRF-Token", csrf)
        .send({ nome: "A fazer" });
      expect(colKanban.status).toBe(201);

      const cardComContrato = await ag
        .post(`/api/v1/kanban/quadros/${qKanban.body.id}/cards`)
        .set("X-CSRF-Token", csrf)
        .send({
          coluna_id: colKanban.body.id,
          titulo: "Card bloqueado",
          prioridade: "media",
          contrato_id: 1,
        });
      expect(cardComContrato.status).toBe(404);

      const cardSemContrato = await ag
        .post(`/api/v1/kanban/quadros/${qKanban.body.id}/cards`)
        .set("X-CSRF-Token", csrf)
        .send({
          coluna_id: colKanban.body.id,
          titulo: "Card ativo",
          prioridade: "media",
          imovel_id: imov.body.id,
        });
      expect(cardSemContrato.status).toBe(201);

      // Reativar reversível via ModulosRegistryService respeitando grafo de dependências
      const registry = app.get(ModulosRegistryService);
      await registry.ativar("contratos");
      await registry.ativar("financeiro");
      await registry.ativar("conciliacao");
      await registry.ativar("operacoes");
      await registry.ativar("ajuda");

      expect((await ag.get("/api/v1/contratos")).status).toBe(200);
      expect((await ag.get("/api/v1/financeiro/cobrancas")).status).toBe(200);
    } finally {
      await app.close();
    }
  });
});
