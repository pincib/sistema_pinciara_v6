import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { PretensaoImovel, TipoImovel } from "@pinciara/shared";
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

describe("6.8 — Imóveis semelhantes (T1–T22)", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());
  let app: INestApplication;

  const envOrig = { ...process.env };

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);

    await criarPrimeiroGestor(db, {
      nome: "Gestor Teste",
      email: "gestor@semelhantes.local",
      senha: "SenhaGestor!2026",
    });

    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(BANCO_KYSELY)
      .useValue(db)
      .compile();

    app = modulo.createNestApplication();
    configurarAplicacaoNest(app);
    await app.init();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    process.env = { ...envOrig };
  });

  afterAll(async () => {
    await app?.close();
    await fecharPool(db, pool);
  });

  async function loginGestor() {
    const ag = request.agent(app.getHttpServer());
    await ag
      .post("/api/v1/auth/login")
      .send({ email: "gestor@semelhantes.local", senha: "SenhaGestor!2026" })
      .expect(200);
    return ag;
  }

  async function inserirProprietario() {
    const p = await db
      .insertInto("pessoas")
      .values({
        codigo: "PR-01",
        nome: "Proprietário Teste",
        tipo_pessoa: "PF",
        papel_principal: "proprietario",
        emails_extras: [],
        pendente: false,
        campos: {},
      })
      .returning("id")
      .executeTakeFirstOrThrow();
    await db
      .insertInto("pessoa_papeis")
      .values({ pessoa_id: p.id, papel: "proprietario" })
      .execute();
    return p.id;
  }

  async function inserirImovel(
    proprietarioId: number,
    dados: {
      codigo: string;
      tipo_imovel?: TipoImovel;
      cidade?: string;
      bairro?: string | null;
      pretensao?: PretensaoImovel;
      locado?: boolean;
      ativo?: boolean;
      deletado?: boolean;
    },
  ) {
    return db.transaction().execute(async (trx) => {
      const res = await trx
        .insertInto("imoveis")
        .values({
          codigo: dados.codigo,
          tipo_imovel: dados.tipo_imovel ?? "apartamento",
          finalidade: "residencial",
          cidade: dados.cidade ?? "Rio de Janeiro",
          bairro: dados.bairro === undefined ? "Copacabana" : dados.bairro,
          estado: "RJ",
          cep: "22040000",
          logradouro: `Rua ${dados.codigo}`,
          numero: "100",
          pretensao: dados.pretensao ?? "venda",
          local_chaves: "imobiliaria",
          locado: dados.locado ?? false,
          pendente: false,
          ativo: dados.ativo ?? true,
          campos: {},
          deletado_em: dados.deletado ? new Date() : null,
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      await trx
        .insertInto("imovel_proprietarios")
        .values({ imovel_id: res.id, pessoa_id: proprietarioId, cota_pb: 10000, ativo: true })
        .execute();
      return res.id;
    });
  }

  async function inserirLead(
    corretorId: number,
    portalId: number,
    dados: {
      codigo: string;
      nome?: string;
      telefone?: string | null;
      email?: string | null;
      tipo_registro?: "contato" | "lead";
      preferencias?: string | null;
      orcamento_centavos?: bigint | null;
      deletado?: boolean;
      imoveis?: number[];
    },
  ) {
    return db.transaction().execute(async (trx) => {
      const lead = await trx
        .insertInto("leads")
        .values({
          codigo: dados.codigo,
          nome: dados.nome ?? `Lead ${dados.codigo}`,
          telefone: dados.telefone === undefined ? "21999990000" : dados.telefone,
          email: dados.email === undefined ? "lead@teste.local" : dados.email,
          tipo_registro: dados.tipo_registro ?? "lead",
          etapa: "novo",
          status_sla: "pendente",
          corretor_id: dados.tipo_registro === "contato" ? null : corretorId,
          portal_origem_id: dados.tipo_registro === "contato" ? null : portalId,
          preferencias: dados.preferencias ?? "perto do metro",
          orcamento_centavos: dados.orcamento_centavos ?? 50000000n,
          campos: {},
          deletado_em: dados.deletado ? new Date() : null,
        })
        .returning("id")
        .executeTakeFirstOrThrow();

      if (dados.imoveis?.length) {
        for (const [i, imovelId] of dados.imoveis.entries()) {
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
      }
      return lead.id;
    });
  }

  it("T1–T22: fallback SQL, filtros, IA mockada, segurança, permissões e cache", async () => {
    const ag = await loginGestor();

    const propId = await inserirProprietario();
    const imA = await inserirImovel(propId, { codigo: "IM-A" });
    const imB = await inserirImovel(propId, { codigo: "IM-B" });
    const imC = await inserirImovel(propId, {
      codigo: "IM-C",
      bairro: "Ipanema",
      pretensao: "ambos",
    });
    const imD = await inserirImovel(propId, { codigo: "IM-D", locado: true });
    await inserirImovel(propId, { codigo: "IM-E", deletado: true });
    await inserirImovel(propId, { codigo: "IM-F", ativo: false });
    const imG = await inserirImovel(propId, { codigo: "IM-G", tipo_imovel: "casa" });
    const imH = await inserirImovel(propId, {
      codigo: "IM-H",
      cidade: "Niterói",
      bairro: "Icaraí",
    });
    await inserirImovel(propId, { codigo: "IM-I", pretensao: "locacao" });
    const imJ = await inserirImovel(propId, { codigo: "IM-J", bairro: null });

    const corretor = await db
      .insertInto("pessoas")
      .values({
        codigo: "CO-01",
        nome: "Corretor Teste",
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
    const listas = await ag.get("/api/v1/listas/portais_origem").expect(200);
    const portal = { id: listas.body.dados[0].id as number };

    const l1 = await inserirLead(corretor.id, portal.id, { codigo: "LE00001", imoveis: [imA] });
    const l3 = await inserirLead(corretor.id, portal.id, {
      codigo: "LE00003",
      imoveis: [imA, imB],
    });
    const l4 = await inserirLead(corretor.id, portal.id, {
      codigo: "LE00004",
      tipo_registro: "contato",
    });
    const l5 = await inserirLead(corretor.id, portal.id, {
      codigo: "LE00005",
      deletado: true,
      imoveis: [imA],
    });

    // T1 + T2 + T22: sem chave -> fallback SQL, filtros, Cache-Control: no-store
    delete process.env.NVIDIA_API_KEY;
    const t1 = await ag.get(`/api/v1/leads/${l1}/imoveis-semelhantes`).expect(200);
    expect(t1.headers["cache-control"]).toBe("no-store");
    expect(t1.body.via_ia).toBe(false);
    const idsT1 = (t1.body.sugestoes as Array<{ imovel_id: number }>).map((s) => s.imovel_id);
    expect(idsT1[0]).toBe(imB);
    // outro tipo (imG) e outra cidade (imH) entram; ordem: bairro > cidade > tipo
    expect(idsT1).toEqual(expect.arrayContaining([imB, imC, imJ, imG, imH]));
    expect(idsT1).toHaveLength(5);
    expect(idsT1[4]).toBe(imH);

    // T3: não repete interesse (L3 tem imA e imB)
    const t3 = await ag.get(`/api/v1/leads/${l3}/imoveis-semelhantes`).expect(200);
    const idsT3 = (t3.body.sugestoes as Array<{ imovel_id: number }>).map((s) => s.imovel_id);
    expect(idsT3).not.toContain(imA);
    expect(idsT3).not.toContain(imB);

    // T4 + T5: lead inexistente e deletado -> 404
    const t4 = await ag.get("/api/v1/leads/999999/imoveis-semelhantes").expect(404);
    expect(t4.body.erro?.codigo).toBe("NAO_ENCONTRADO");
    await ag.get(`/api/v1/leads/${l5}/imoveis-semelhantes`).expect(404);

    // T6: lead sem imóveis -> 200 vazio
    const t6 = await ag.get(`/api/v1/leads/${l4}/imoveis-semelhantes`).expect(200);
    expect(t6.body).toEqual({ sugestoes: [], via_ia: false });

    // T8 + T18 + T19: IA mockada com JSON válido, sem vazar PII nem chave
    process.env.NVIDIA_API_KEY = "nvapi-teste-secreto";
    process.env.NVIDIA_API_URL = "https://mock.nvidia.local/v1";
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify([
                  { id: imC, motivo: "Ótima opção em Ipanema" },
                  { id: imB, motivo: "Mesmo bairro" },
                ]),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const t8 = await ag.get(`/api/v1/leads/${l1}/imoveis-semelhantes`).expect(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(t8.body.via_ia).toBe(true);
    expect(t8.body.sugestoes.map((s: { imovel_id: number }) => s.imovel_id)).toEqual([imC, imB]);
    expect(t8.body.sugestoes[0].motivo).toBe("Ótima opção em Ipanema");
    expect(JSON.stringify(t8.body)).not.toContain("nvapi-teste-secreto");

    const [urlChamada, initChamada] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(urlChamada).toBe("https://mock.nvidia.local/v1/chat/completions");
    expect((initChamada.headers as Record<string, string>).Authorization).toBe(
      "Bearer nvapi-teste-secreto",
    );
    const corpoIa = String(initChamada.body);
    expect(corpoIa).not.toContain("21999990000");
    expect(corpoIa).not.toContain("lead@teste.local");
    expect(corpoIa).not.toContain("Lead LE00001");

    // T9: IA com texto ao redor
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            { message: { content: `Claro!\n\`\`\`json\n[{"id":${imB},"motivo":"Top"}]\n\`\`\`` } },
          ],
        }),
        { status: 200 },
      ),
    );
    const t9 = await ag.get(`/api/v1/leads/${l1}/imoveis-semelhantes`).expect(200);
    expect(t9.body.via_ia).toBe(true);

    // T10 + T15: IA inventa id + motivo gigante (>200 chars)
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify([
                  { id: 999999, motivo: "inexistente" },
                  { id: imD, motivo: "locado" },
                  { id: imB, motivo: "x".repeat(5000) },
                ]),
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );
    const t10 = await ag.get(`/api/v1/leads/${l1}/imoveis-semelhantes`).expect(200);
    expect(t10.body.sugestoes).toHaveLength(1);
    expect(t10.body.sugestoes[0].imovel_id).toBe(imB);
    expect(t10.body.sugestoes[0].motivo).toHaveLength(200);

    // T11 + T12 + T13: só ids inválidos, lixo e HTTP 401/429/500 -> fallback SQL
    for (const resp of [
      new Response(
        JSON.stringify({ choices: [{ message: { content: `[{"id":${imD},"motivo":"x"}]` } }] }),
        { status: 200 },
      ),
      new Response(JSON.stringify({ choices: [{ message: { content: "não sei" } }] }), {
        status: 200,
      }),
      new Response("err", { status: 401 }),
      new Response("err", { status: 429 }),
      new Response("err", { status: 500 }),
    ]) {
      fetchMock.mockResolvedValueOnce(resp);
      const r = await ag.get(`/api/v1/leads/${l1}/imoveis-semelhantes`).expect(200);
      expect(r.body.via_ia).toBe(false);
      expect(r.body.sugestoes.length).toBeGreaterThan(0);
    }

    // T20: sem sessão -> 401
    await request(app.getHttpServer()).get(`/api/v1/leads/${l1}/imoveis-semelhantes`).expect(401);

    // T7: sem candidatos -> NVIDIA não é chamada
    await db
      .updateTable("imoveis")
      .set({ deletado_em: new Date() })
      .where("id", "in", [imB, imC, imJ, imG, imH])
      .execute();
    fetchMock.mockClear();
    const t7 = await ag.get(`/api/v1/leads/${l1}/imoveis-semelhantes`).expect(200);
    expect(t7.body).toEqual({ sugestoes: [], via_ia: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
