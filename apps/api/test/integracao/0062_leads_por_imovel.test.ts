import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { TipoImovel } from "@pinciara/shared";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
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

describe("Oportunidades: leads por imóvel", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());
  let app: INestApplication;
  const envOrig = { ...process.env };

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
    await criarPrimeiroGestor(db, {
      nome: "Gestor Teste",
      email: "gestor@oportunidades.local",
      senha: "SenhaGestor!2026",
    });
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(BANCO_KYSELY)
      .useValue(db)
      .compile();
    app = modulo.createNestApplication();
    configurarAplicacaoNest(app);
    await app.init();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...envOrig };
  });

  afterAll(async () => {
    await app?.close();
    await fecharPool(db, pool);
  });

  async function inserirImovel(
    propId: number,
    d: {
      codigo: string;
      tipo_imovel: TipoImovel;
      bairro?: string;
      pendente?: boolean;
      finalidade?: "comercial" | "residencial" | "ambos";
    },
  ) {
    return db.transaction().execute(async (trx) => {
      const res = await trx
        .insertInto("imoveis")
        .values({
          codigo: d.codigo,
          tipo_imovel: d.tipo_imovel,
          finalidade: d.finalidade ?? "comercial",
          cidade: "Rio de Janeiro",
          bairro: d.bairro ?? "Centro",
          estado: "RJ",
          cep: "20040000",
          logradouro: `Rua ${d.codigo}`,
          numero: "1",
          pretensao: "locacao",
          local_chaves: "imobiliaria",
          locado: false,
          pendente: d.pendente ?? false,
          ativo: true,
          campos: {},
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      await trx
        .insertInto("imovel_proprietarios")
        .values({
          imovel_id: res.id,
          pessoa_id: propId,
          cota_pb: 10000,
          ativo: true,
        })
        .execute();
      return res.id;
    });
  }

  let corretorId = 0;

  async function inserirLead(
    portalId: number,
    d: {
      codigo: string;
      etapa: "novo" | "perdido" | "ganho";
      imoveis: number[];
      deletado?: boolean;
    },
  ) {
    return db.transaction().execute(async (trx) => {
      const lead = await trx
        .insertInto("leads")
        .values({
          corretor_id: corretorId,
          codigo: d.codigo,
          nome: `Lead ${d.codigo}`,
          telefone: "21988887777",
          email: "lead@oportunidade.local",
          tipo_registro: "lead",
          etapa: d.etapa,
          motivo_perda: d.etapa === "perdido" ? "preco" : null,
          motivo_detalhe: d.etapa === "perdido" ? "Achou caro" : null,
          status_sla: "pendente",
          portal_origem_id: portalId,
          preferencias: "loja de rua",
          orcamento_centavos: 1000000n,
          campos: {},
          deletado_em: d.deletado ? new Date() : null,
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      for (const [i, imovelId] of d.imoveis.entries()) {
        await trx
          .insertInto("lead_imoveis")
          .values({
            lead_id: lead.id,
            imovel_id: imovelId,
            prioridade: i + 1,
            interesse: "alto",
          })
          .execute();
      }
      return lead.id;
    });
  }

  it("lista leads para imóvel não pendente, com IA e notificação manual", async () => {
    const ag = request.agent(app.getHttpServer());
    const login = await ag
      .post("/api/v1/auth/login")
      .send({ email: "gestor@oportunidades.local", senha: "SenhaGestor!2026" })
      .expect(200);

    const prop = await db
      .insertInto("pessoas")
      .values({
        codigo: "PR-01",
        nome: "Proprietário",
        tipo_pessoa: "PF",
        papel_principal: "proprietario",
        emails_extras: [],
        pendente: false,
        campos: {},
      })
      .returning("id")
      .executeTakeFirstOrThrow();
    const corretor = await db
      .insertInto("pessoas")
      .values({
        codigo: "CO-01",
        nome: "Corretor",
        tipo_pessoa: "PF",
        papel_principal: "corretor",
        emails_extras: [],
        pendente: false,
        campos: {},
      })
      .returning("id")
      .executeTakeFirstOrThrow();
    await db
      .insertInto("pessoa_papeis")
      .values({ pessoa_id: corretor.id, papel: "corretor" })
      .execute();
    corretorId = corretor.id;
    const listas = await ag.get("/api/v1/listas/portais_origem").expect(200);
    const portalId = listas.body.dados[0].id as number;

    const novo = await inserirImovel(prop.id, {
      codigo: "LJ-NOVA",
      tipo_imovel: "loja",
    });
    const pendente = await inserirImovel(prop.id, {
      codigo: "LJ-PEND",
      tipo_imovel: "loja",
      pendente: true,
    });
    const casa = await inserirImovel(prop.id, {
      codigo: "CS-01",
      tipo_imovel: "casa",
    });
    const salaCentro = await inserirImovel(prop.id, {
      codigo: "SL-01",
      tipo_imovel: "sala",
    });
    const salaLonge = await inserirImovel(prop.id, {
      codigo: "SL-02",
      tipo_imovel: "sala",
      bairro: "Barra",
    });

    const lNovo = await inserirLead(portalId, {
      codigo: "LE00010",
      etapa: "novo",
      imoveis: [salaLonge, salaCentro],
    });
    const lPerdido = await inserirLead(portalId, {
      codigo: "LE00011",
      etapa: "perdido",
      imoveis: [salaLonge],
    });
    const lGanho = await inserirLead(portalId, {
      codigo: "LE00012",
      etapa: "ganho",
      imoveis: [salaCentro],
    });
    const lDeletado = await inserirLead(portalId, {
      codigo: "LE00013",
      etapa: "novo",
      imoveis: [salaCentro],
      deletado: true,
    });

    // Não apto: pendente -> nada, sem chamar IA.
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const rPend = await ag.get(`/api/v1/leads/por-imovel/${pendente}`).expect(200);
    expect(rPend.body).toEqual({ leads: [], via_ia: false, apto: false });
    expect(fetchMock).not.toHaveBeenCalled();

    // Residencial também é apto.
    delete process.env.NVIDIA_API_KEY;
    const rCasa = await ag.get(`/api/v1/leads/por-imovel/${casa}`).expect(200);
    expect(rCasa.body.apto).toBe(true);
    expect(rCasa.body.leads).toHaveLength(2);

    // Fallback SQL: lead com interesse no mesmo bairro primeiro; perdido entra; ganho/deletado não.
    const sqlRes = await ag.get(`/api/v1/leads/por-imovel/${novo}`).expect(200);
    expect(sqlRes.headers["cache-control"]).toBe("no-store");
    expect(sqlRes.body.via_ia).toBe(false);
    const ids = (sqlRes.body.leads as Array<{ lead_id: number }>).map((l) => l.lead_id);
    expect(ids).toEqual([lNovo, lPerdido]);
    expect(ids).not.toContain(lGanho);
    expect(ids).not.toContain(lDeletado);
    expect(sqlRes.body.leads[1].motivo_perda).toBe("preco");

    // IA: reordena, ignora id inventado e não recebe dados pessoais.
    process.env.NVIDIA_API_KEY = "nvapi-teste";
    process.env.NVIDIA_MODELO = "modelo-teste";
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify([
                  { id: 999999, motivo: "inventado" },
                  {
                    id: lPerdido,
                    motivo: "Perdido por preço; imóvel novo é mais barato",
                  },
                ]),
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );
    const iaRes = await ag.get(`/api/v1/leads/por-imovel/${novo}`).expect(200);
    expect(iaRes.body.via_ia).toBe(true);
    expect(iaRes.body.leads.map((l: { lead_id: number }) => l.lead_id)).toEqual([lPerdido]);
    const corpoIa = String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body);
    expect(corpoIa).toContain("nunca suponha");
    expect(corpoIa).not.toContain("21988887777");
    expect(corpoIa).not.toContain("lead@oportunidade.local");
    expect(corpoIa).not.toContain("Lead LE00011");

    // Imóvel inexistente -> 404.
    await ag.get("/api/v1/leads/por-imovel/999999").expect(404);

    // Notificação manual: cria uma vez, depois não duplica.
    const n1 = await ag
      .post(`/api/v1/leads/${lPerdido}/notificar-oportunidade`)
      .set("X-CSRF-Token", login.body.csrf as string)
      .send({ imovel_id: novo })
      .expect(201);
    expect(n1.body).toEqual({ criado: true });
    const n2 = await ag
      .post(`/api/v1/leads/${lPerdido}/notificar-oportunidade`)
      .set("X-CSRF-Token", login.body.csrf as string)
      .send({ imovel_id: novo })
      .expect(201);
    expect(n2.body).toEqual({ criado: false });
    const avisos = await db
      .selectFrom("avisos")
      .select(["mensagem", "link"])
      .where("origem_chave", "=", `oportunidade:${novo}:${lPerdido}`)
      .execute();
    expect(avisos).toHaveLength(1);
    expect(avisos[0]?.link).toBe(`/comercial/leads/${lPerdido}`);

    await ag
      .post(`/api/v1/leads/${lPerdido}/notificar-oportunidade`)
      .set("X-CSRF-Token", login.body.csrf as string)
      .send({ imovel_id: "x" })
      .expect(400);
    await request(app.getHttpServer()).get(`/api/v1/leads/por-imovel/${novo}`).expect(401);
  });

  it("lead → imóveis não sugere imóvel pendente", async () => {
    const ag = request.agent(app.getHttpServer());
    await ag
      .post("/api/v1/auth/login")
      .send({ email: "gestor@oportunidades.local", senha: "SenhaGestor!2026" })
      .expect(200);
    delete process.env.NVIDIA_API_KEY;
    const lead = await db
      .selectFrom("leads")
      .select("id")
      .where("codigo", "=", "LE00010")
      .executeTakeFirstOrThrow();
    const r = await ag.get(`/api/v1/leads/${lead.id}/imoveis-semelhantes`).expect(200);
    const codigos = (r.body.sugestoes as Array<{ codigo: string }>).map((s) => s.codigo);
    expect(codigos).toContain("LJ-NOVA");
    expect(codigos).not.toContain("LJ-PEND");
  });

  it("separa residencial de comercial nos dois sentidos", async () => {
    const ag = request.agent(app.getHttpServer());
    await ag
      .post("/api/v1/auth/login")
      .send({ email: "gestor@oportunidades.local", senha: "SenhaGestor!2026" })
      .expect(200);
    delete process.env.NVIDIA_API_KEY;
    const prop = await db
      .selectFrom("pessoas")
      .select("id")
      .where("codigo", "=", "PR-01")
      .executeTakeFirstOrThrow();
    const portal = (await ag.get("/api/v1/listas/portais_origem").expect(200)).body.dados[0].id;

    const apto = await inserirImovel(prop.id, {
      codigo: "AP-RES",
      tipo_imovel: "apartamento",
      finalidade: "residencial",
    });
    const apto2 = await inserirImovel(prop.id, {
      codigo: "AP-RES2",
      tipo_imovel: "apartamento",
      finalidade: "residencial",
    });
    const loja = await inserirImovel(prop.id, {
      codigo: "LJ-COM",
      tipo_imovel: "loja",
    });
    const leadRes = await inserirLead(portal, {
      codigo: "LE00091",
      etapa: "novo",
      imoveis: [apto2],
    });
    const leadCom = await inserirLead(portal, {
      codigo: "LE00092",
      etapa: "novo",
      imoveis: [loja],
    });

    const interessados = await ag.get(`/api/v1/leads/por-imovel/${apto}`).expect(200);
    const codigosLeads = (interessados.body.leads as Array<{ codigo: string }>).map(
      (l) => l.codigo,
    );
    expect(codigosLeads).toContain("LE00091");
    expect(codigosLeads).not.toContain("LE00092");

    const sugRes = await ag.get(`/api/v1/leads/${leadRes}/imoveis-semelhantes`).expect(200);
    const codRes = (sugRes.body.sugestoes as Array<{ codigo: string }>).map((x) => x.codigo);
    expect(codRes).toContain("AP-RES");
    expect(codRes).not.toContain("LJ-COM");

    const sugCom = await ag.get(`/api/v1/leads/${leadCom}/imoveis-semelhantes`).expect(200);
    const codCom = (sugCom.body.sugestoes as Array<{ codigo: string }>).map((x) => x.codigo);
    expect(codCom).not.toContain("AP-RES");
  });
});
