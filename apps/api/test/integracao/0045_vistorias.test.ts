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

describe("7.2 — Vistoria: vínculo obrigatório, emissão, prazo de contestação 5 dias e comparação", () => {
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

  it("exige contrato em entrada/saída, aceita contestação no 5º dia e recusa no 6º, e compara cômodos e itens", async () => {
    let agoraFake = new Date("2026-11-10T14:00:00.000Z");

    await criarPrimeiroGestor(db, {
      nome: "Gestor Vistoria",
      email: "gestor@vistoria.local",
      senha: "SenhaGestor!2026",
    });

    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(BANCO_KYSELY)
      .useValue(db)
      .overrideProvider(RELOGIO_TOKEN)
      .useValue({ agora: () => new Date(agoraFake.getTime()) })
      .compile();

    const app = modulo.createNestApplication();
    configurarAplicacaoNest(app);
    await app.init();

    try {
      const srv = app.getHttpServer();
      const ag = request.agent(srv);
      const entrar = async () => {
        const res = await ag
          .post("/api/v1/auth/login")
          .send({ email: "gestor@vistoria.local", senha: "SenhaGestor!2026" });
        expect(res.status).toBe(200);
        return res.body.csrf as string;
      };
      let csrf = await entrar();

      const prop = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Prop Vistoria",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0201",
        papel_principal: "proprietario",
      });
      const imov = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Vistoria",
          numero: "200",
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
          nome: "Inquilino Vistoria",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0202",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
        });

      const ct = await ag
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          tipo_locacao: "residencial",
          inicio: "2026-11-01",
          fim: "2027-10-31",
          aluguel_centavos: "220000",
          taxa_adm_pb: 1000,
          dia_vencimento: 10,
          indice_reajuste: "IPCA",
          multa_rescisao_meses: 3,
          inquilinos: [{ pessoa_id: inq.body.id, cota_pb: 10000 }],
        });
      expect(ct.status).toBe(201);
      const contratoId = ct.body.id as number;
      await ag.post(`/api/v1/contratos/${contratoId}/ativar`).set("X-CSRF-Token", csrf).send({});

      // 1. Entrada sem contrato recusada; cautelar sem contrato aceita
      const entradaSemContrato = await ag.post("/api/v1/vistorias").set("X-CSRF-Token", csrf).send({
        imovel_id: imovelId,
        tipo: "entrada",
        data: "2026-11-10",
      });
      expect([400, 422]).toContain(entradaSemContrato.status);

      const cautelarSemContrato = await ag
        .post("/api/v1/vistorias")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          tipo: "cautelar",
          data: "2026-11-10",
        });
      expect(cautelarSemContrato.status).toBe(201);

      // 2. Criar vistoria de entrada e emitir em 2026-11-10 (prazo até 2026-11-15)
      const ent = await ag.post("/api/v1/vistorias").set("X-CSRF-Token", csrf).send({
        imovel_id: imovelId,
        contrato_id: contratoId,
        tipo: "entrada",
        data: "2026-11-10",
      });
      expect(ent.status).toBe(201);
      expect(ent.body.codigo).toMatch(/^VT\d+$/);

      const addEnt = await ag
        .post(`/api/v1/vistorias/${ent.body.id}/itens`)
        .set("X-CSRF-Token", csrf)
        .send({
          itens: [
            { comodo: "Sala", item: "Pintura", estado: "excelente" },
            { comodo: "Sala", item: "Controle Ar", estado: "bom" },
            { comodo: "Cozinha", item: "Pia", estado: "bom" },
          ],
        });
      expect(addEnt.status).toBe(201);
      expect(addEnt.body.itens).toHaveLength(3);

      const emit = await ag
        .post(`/api/v1/vistorias/${ent.body.id}/emitir`)
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(emit.status).toBe(200);
      expect(emit.body.estado).toBe("emitida");
      expect(emit.body.prazo_contestacao_ate).toBe("2026-11-15");

      // Criar vistoria de saída também em 2026-11-10 para testar recusa no 6º dia + comparação
      const sai = await ag.post("/api/v1/vistorias").set("X-CSRF-Token", csrf).send({
        imovel_id: imovelId,
        contrato_id: contratoId,
        tipo: "saida",
        data: "2026-11-10",
      });
      expect(sai.status).toBe(201);

      await ag
        .post(`/api/v1/vistorias/${sai.body.id}/itens`)
        .set("X-CSRF-Token", csrf)
        .send({
          itens: [
            { comodo: "Sala", item: "Pintura", estado: "ruim", observacao: "Manchas escuras" },
            { comodo: "Cozinha", item: "Pia", estado: "bom" },
          ],
        });

      await ag.post(`/api/v1/vistorias/${sai.body.id}/emitir`).set("X-CSRF-Token", csrf).send({});

      // 3. No 5º dia corrido (2026-11-15) aceita contestação; no 6º dia (2026-11-16) recusa
      agoraFake = new Date("2026-11-15T20:00:00.000Z");
      csrf = await entrar();
      const contDia5 = await ag
        .post(`/api/v1/vistorias/${ent.body.id}/contestacoes`)
        .set("X-CSRF-Token", csrf)
        .send({ texto: "Rodapé da sala apresenta risco prévio" });
      expect(contDia5.status).toBe(200);
      expect(contDia5.body.estado).toBe("contestada");

      agoraFake = new Date("2026-11-16T12:00:00.000Z");
      csrf = await entrar();
      const contDia6 = await ag
        .post(`/api/v1/vistorias/${sai.body.id}/contestacoes`)
        .set("X-CSRF-Token", csrf)
        .send({ texto: "Contestação tardia no 6º dia" });
      expect(contDia6.status).toBe(422);
      expect(contDia6.body.erro?.codigo).toBe("REGRA_NEGOCIO");
      expect(contDia6.body.erro?.mensagem).toContain("PRAZO_CONTESTACAO_ENCERRADO");

      // 4. Comparação entrada x saída detecta degradação (Pintura) e item faltante (Controle Ar)
      const cmp = await ag.get(
        `/api/v1/vistorias/comparar?entrada=${ent.body.id}&saida=${sai.body.id}`,
      );
      expect(cmp.status).toBe(200);
      expect(cmp.body.degradacoes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            comodo: "Sala",
            item: "Pintura",
            estado_entrada: "excelente",
            estado_saida: "ruim",
          }),
        ]),
      );
      expect(cmp.body.faltantes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            comodo: "Sala",
            item: "Controle Ar",
          }),
        ]),
      );

      const { rows } = await sql<{ count: string }>`SELECT count(*) FROM public.vistorias`.execute(
        db,
      );
      expect(Number(rows[0]?.count)).toBe(3);
    } finally {
      await app.close();
    }
  });
});
