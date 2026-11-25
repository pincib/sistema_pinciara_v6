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

describe("3.4 — Linha do tempo append-only, aditivos e rescisão Lei 8.245/91 art. 4º", () => {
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

  it("bloqueia mutação SQL na linha do tempo, executa aditivo, simula sem gravar e calcula rescisão exata no dia 1 e último dia", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Eventos",
      email: "gestor@eventos.local",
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
        .send({ email: "gestor@eventos.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const resProp = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Dono Rescisao",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0001",
        papel_principal: "proprietario",
      });
      const propId = resProp.body.id as number;

      const resImovel = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Rescisão",
          numero: "300",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: propId, cota_pb: 10000 }],
        });
      const imovelId = resImovel.body.id as number;

      const listas = await ag.get("/api/v1/listas/portais_origem");
      const portalId = (listas.body.dados[0]?.id as number | undefined) ?? 1;

      const resInq = await ag
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "Inquilino Rescisao",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0002",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
        });
      const inqId = resInq.body.id as number;

      // Contrato de 10 dias exatos (2026-01-01 a 2026-01-10 = 10 dias inclusivo), aluguel R$ 1.000,00, multa 3 meses (R$ 3.000,00 = 300000 centavos)
      const resContrato = await ag
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrf)
        .send({
          imovel_id: imovelId,
          inicio: "2026-01-01",
          fim: "2026-01-10",
          dia_vencimento: 5,
          aluguel_centavos: "100000",
          multa_rescisao_meses: 3,
          inquilinos: [{ pessoa_id: inqId, cota_pb: 10000 }],
        });
      expect(resContrato.status).toBe(201);
      const contratoId = resContrato.body.id as number;

      const resAtivar = await ag
        .post(`/api/v1/contratos/${contratoId}/ativar`)
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(resAtivar.status).toBe(200);
      const versaoPosAtivar = resAtivar.body.versao as number;

      // Aditivo muda aluguel para R$ 2.000,00 (multa integral = 600000 centavos) e estende fim para 2026-01-20 (20 dias exatos)
      const resAditivo = await ag
        .post(`/api/v1/contratos/${contratoId}/aditivos`)
        .set("X-CSRF-Token", csrf)
        .send({
          versao: versaoPosAtivar,
          data_evento: "2026-01-02",
          descricao: "Readequação de prazo e aluguel por aditivo",
          novo_aluguel_centavos: "200000",
          novo_fim: "2026-01-20",
        });
      expect(resAditivo.status).toBe(201);

      // Trigger bloqueia UPDATE e DELETE direto em contrato_eventos
      const tlAntes = await ag.get(`/api/v1/contratos/${contratoId}/linha-do-tempo`);
      expect(tlAntes.status).toBe(200);
      const primeiroEventoId = tlAntes.body.dados[0].id as string;

      await expect(
        sql`UPDATE public.contrato_eventos SET tipo = 'rescisao' WHERE id = ${primeiroEventoId}`.execute(
          db,
        ),
      ).rejects.toThrow(/REGISTRO_IMUTAVEL_APPEND_ONLY/);

      await expect(
        sql`DELETE FROM public.contrato_eventos WHERE id = ${primeiroEventoId}`.execute(db),
      ).rejects.toThrow(/REGISTRO_IMUTAVEL_APPEND_ONLY/);

      // Simulação em dia 1 (2026-01-01): 20 dias totais (01..20 inclusivo), 19 faltando -> 600000 * 19 / 20 = 570000 centavos
      const simDia1 = await ag
        .post(`/api/v1/contratos/${contratoId}/rescisao/simulacao`)
        .set("X-CSRF-Token", csrf)
        .send({ data_rescisao: "2026-01-01" });
      expect(simDia1.status).toBe(200);
      expect(simDia1.body.dias_do_contrato).toBe(20);
      expect(simDia1.body.dias_que_faltam).toBe(19);
      expect(simDia1.body.multa_integral_centavos).toBe("600000");
      expect(simDia1.body.multa_proporcional_centavos).toBe("570000");

      // Simulação no último dia (2026-01-20): 0 dias faltando -> multa = 0 centavos
      const simUltimo = await ag
        .post(`/api/v1/contratos/${contratoId}/rescisao/simulacao`)
        .set("X-CSRF-Token", csrf)
        .send({ data_rescisao: "2026-01-20" });
      expect(simUltimo.status).toBe(200);
      expect(simUltimo.body.dias_do_contrato).toBe(20);
      expect(simUltimo.body.dias_que_faltam).toBe(0);
      expect(simUltimo.body.multa_proporcional_centavos).toBe("0");

      // Simulação NÃO grava evento nem muda status do contrato
      const ctCheck = await ag.get(`/api/v1/contratos/${contratoId}`);
      expect(ctCheck.body.status).toBe("ativo");
      const tlPosSim = await ag.get(`/api/v1/contratos/${contratoId}/linha-do-tempo`);
      expect(tlPosSim.body.total).toBe(tlAntes.body.total);

      // Rescisão efetiva em 2026-01-11 (9 dias faltando -> 600000 * 9 / 20 = 270000 centavos)
      const resRescindir = await ag
        .post(`/api/v1/contratos/${contratoId}/rescisao`)
        .set("X-CSRF-Token", csrf)
        .send({ data_rescisao: "2026-01-11", motivo: "Entrega antecipada das chaves" });
      expect(resRescindir.status).toBe(200);
      expect(resRescindir.body.contrato.status).toBe("rescindido");
      expect(resRescindir.body.calculo.dias_que_faltam).toBe(9);
      expect(resRescindir.body.calculo.multa_proporcional_centavos).toBe("270000");

      // Imóvel liberado (locado = false) e linha do tempo contém rescisão
      const imPos = await ag.get(`/api/v1/imoveis/${imovelId}`);
      expect(imPos.body.locado).toBe(false);

      const tlFinal = await ag.get(`/api/v1/contratos/${contratoId}/linha-do-tempo`);
      const tipos = (tlFinal.body.dados as Array<{ tipo: string }>).map((e) => e.tipo);
      expect(tipos).toContain("criado");
      expect(tipos).toContain("ativacao");
      expect(tipos).toContain("aditivo");
      expect(tipos).toContain("rescisao");
    } finally {
      await app.close();
    }
  });
});
