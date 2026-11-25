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

describe("7.1 — Manutenção: orçamentos, teto 50000, aprovação, recorrência e conclusão transacional", () => {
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

  it("aprova <= 50000 automático, bloqueia execução > teto até aprovação com justificativa >= 3, detecta recorrência e gera despesa + cobrança de reembolso", async () => {
    const agoraFixo = new Date("2026-11-18T14:00:00.000Z");

    await criarPrimeiroGestor(db, {
      nome: "Gestor Operacoes",
      email: "gestor@manut.local",
      senha: "SenhaGestor!2026",
    });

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
      const ag = request.agent(srv);
      const login = await ag
        .post("/api/v1/auth/login")
        .send({ email: "gestor@manut.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const prop = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Prop Manut",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0101",
        papel_principal: "proprietario",
      });
      const imov = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Manut",
          numero: "100",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: prop.body.id, cota_pb: 10000 }],
        });
      const imovelId = imov.body.id as number;
      const listas = await ag.get("/api/v1/listas/portais_origem");
      const portalId = listas.body.dados[0].id as number;

      const inq = await ag
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "Inquilino Manut",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0102",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
        });

      const prestador = await ag
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "João Encanador",
          cpf_cnpj: "11144477735",
          telefone: "(21) 99999-0103",
          papel_principal: "prestador",
          dados_prestador: { servico_prestado: "Hidráulica" },
        });

      const ct = await ag
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          tipo_locacao: "residencial",
          inicio: "2026-11-01",
          fim: "2027-10-31",
          aluguel_centavos: "200000",
          taxa_adm_pb: 1000,
          dia_vencimento: 10,
          indice_reajuste: "IPCA",
          multa_rescisao_meses: 3,
          inquilinos: [{ pessoa_id: inq.body.id, cota_pb: 10000 }],
        });
      expect(ct.status, JSON.stringify(ct.body)).toBe(201);
      const contratoId = ct.body.id as number;
      const ativar = await ag
        .post(`/api/v1/contratos/${contratoId}/ativar`)
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(ativar.status, JSON.stringify(ativar.body)).toBe(200);

      // 1. Chamado <= teto padrão (50000) aprova automaticamente e gera despesa sem reembolso (responsavel=proprietario)
      const m1 = await ag.post("/api/v1/manutencoes").set("X-CSRF-Token", csrf).send({
        imovel_id: imovelId,
        contrato_id: contratoId,
        categoria: "hidraulica",
        descricao: "Troca de torneira",
        prioridade: "media",
        responsavel_custo: "proprietario",
      });
      expect(m1.status).toBe(201);
      expect(m1.body.codigo).toMatch(/^MA\d+$/);
      expect(m1.body.teto_aplicado_centavos).toBe("50000");
      expect(m1.body.recorrente).toBe(false);

      const orc1 = await ag
        .post(`/api/v1/manutencoes/${m1.body.id}/orcamentos`)
        .set("X-CSRF-Token", csrf)
        .send({ fornecedor_pessoa_id: prestador.body.id, valor_centavos: "45000" });
      expect(orc1.status).toBe(201);
      expect(orc1.body.estado).toBe("aprovada");
      expect(orc1.body.orcamentos[0].aprovado).toBe(true);
      expect(orc1.body.orcamentos[0].aprovado_por).toBe("sistema");

      // Segundo orçamento aprovado barrado pela UNIQUE parcial / regra
      const orcDup = await ag
        .post(`/api/v1/manutencoes/${m1.body.id}/orcamentos`)
        .set("X-CSRF-Token", csrf)
        .send({ fornecedor_pessoa_id: prestador.body.id, valor_centavos: "30000" });
      expect(orcDup.status).toBe(422);

      await ag.post(`/api/v1/manutencoes/${m1.body.id}/iniciar`).set("X-CSRF-Token", csrf);
      const concl1 = await ag
        .post(`/api/v1/manutencoes/${m1.body.id}/concluir`)
        .set("X-CSRF-Token", csrf)
        .send({ vencimento_despesa: "2026-11-25" });
      expect(concl1.status).toBe(200);
      expect(concl1.body.estado).toBe("concluida");
      expect(concl1.body.despesa_id).toBeTypeOf("number");
      expect(concl1.body.cobranca_id).toBeNull();

      // 2. Chamado acima do teto, responsavel=inquilino -> bloqueia iniciar, aprova com justificativa, conclui gerando despesa + cobrança de reembolso
      const m2 = await ag.post("/api/v1/manutencoes").set("X-CSRF-Token", csrf).send({
        imovel_id: imovelId,
        contrato_id: contratoId,
        categoria: "hidraulica",
        descricao: "Vazamento no registro",
        prioridade: "urgente",
        responsavel_custo: "inquilino",
      });
      expect(m2.status).toBe(201);

      const orcAlto = await ag
        .post(`/api/v1/manutencoes/${m2.body.id}/orcamentos`)
        .set("X-CSRF-Token", csrf)
        .send({ fornecedor_pessoa_id: prestador.body.id, valor_centavos: "80000" });
      expect(orcAlto.status).toBe(201);
      expect(orcAlto.body.estado).toBe("aguardando_aprovacao");
      expect(orcAlto.body.orcamentos[0].aprovado).toBe(false);

      // Bloqueia execução enquanto aguardando aprovação
      const bloqIniciar = await ag
        .post(`/api/v1/manutencoes/${m2.body.id}/iniciar`)
        .set("X-CSRF-Token", csrf);
      expect(bloqIniciar.status).toBe(422);

      // Aprovação sem justificativa >= 3 recusada
      const aprovCurta = await ag
        .post(`/api/v1/manutencoes/${m2.body.id}/aprovacao`)
        .set("X-CSRF-Token", csrf)
        .send({ justificativa: "ok" });
      expect(aprovCurta.status).toBe(400);

      const aprovOk = await ag
        .post(`/api/v1/manutencoes/${m2.body.id}/aprovacao`)
        .set("X-CSRF-Token", csrf)
        .send({ justificativa: "Proprietário autorizou serviço emergencial" });
      expect(aprovOk.status).toBe(200);
      expect(aprovOk.body.estado).toBe("aprovada");

      const ini2 = await ag
        .post(`/api/v1/manutencoes/${m2.body.id}/iniciar`)
        .set("X-CSRF-Token", csrf);
      expect(ini2.status).toBe(200);

      const concl2 = await ag
        .post(`/api/v1/manutencoes/${m2.body.id}/concluir`)
        .set("X-CSRF-Token", csrf)
        .send({ vencimento_despesa: "2026-11-28" });
      expect(concl2.status).toBe(200);
      expect(concl2.body.estado).toBe("concluida");
      expect(concl2.body.despesa_id).toBeTypeOf("number");
      expect(concl2.body.cobranca_id).toBeTypeOf("number");

      const despRes = await ag.get(`/api/v1/financeiro/despesas?imovel_id=${imovelId}`);
      expect(despRes.status).toBe(200);
      const despAlvo = (
        despRes.body.dados as Array<{ id: number; valor_centavos: string; recobrar: boolean }>
      ).find((d) => d.id === concl2.body.despesa_id);
      expect(despAlvo).toBeDefined();
      expect(despAlvo?.valor_centavos).toBe("80000");
      expect(despAlvo?.recobrar).toBe(true);

      const cobRes = await ag.get(`/api/v1/financeiro/cobrancas/${concl2.body.cobranca_id}`);
      expect(cobRes.status).toBe(200);
      expect(
        cobRes.body.itens.some(
          (it: { recobrado_de_despesa_id: number | null; valor_centavos: string }) =>
            it.recobrado_de_despesa_id === concl2.body.despesa_id && it.valor_centavos === "80000",
        ),
      ).toBe(true);

      // 3. 3º chamado mesma categoria + imóvel em 6 meses dispara recorrência
      const m3 = await ag.post("/api/v1/manutencoes").set("X-CSRF-Token", csrf).send({
        imovel_id: imovelId,
        categoria: "hidraulica",
        descricao: "Nova infiltração na tubulação",
        prioridade: "alta",
        responsavel_custo: "imobiliaria",
      });
      expect(m3.status).toBe(201);
      expect(m3.body.recorrente).toBe(true);
    } finally {
      await app.close();
    }
  });
});
