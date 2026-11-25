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
import { semearIrrfTeste } from "../helpers/irrf-fixture.js";

function carregarEnvRaiz(): void {
  const caminhoEnv = resolve(process.cwd(), "../../.env");
  const caminhoEnvAtual = resolve(process.cwd(), ".env");
  const alvo = existsSync(caminhoEnv) ? caminhoEnv : caminhoEnvAtual;
  if (existsSync(alvo) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(alvo);
  }
}

carregarEnvRaiz();

describe("4.11 — Fechamento de mês com travas SQL em todas tabelas (incl. anexos C6) e reabertura", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
    await sql`UPDATE public.modulos_ativos SET ativo = true, ativado_em = now(), desativado_em = NULL`.execute(
      db,
    );
    await semearIrrfTeste(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("bloqueia competência futura e baixa sem repasse, trava tabelas e anexos de despesa (423/SQL) e exige gestor na reabertura", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Fechamento",
      email: "gestor@fechamento.local",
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
      const agGestor = request.agent(srv);
      const loginGestor = await agGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor@fechamento.local", senha: "SenhaGestor!2026" });
      const csrfGestor = loginGestor.body.csrf as string;

      await agGestor
        .put("/api/v1/perfis/matriz")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          itens: [
            { perfil: "financeiro", modulo: "financeiro", acao: "gerenciar", permitido: true },
          ],
        });

      const resFin = await agGestor.post("/api/v1/usuarios").set("X-CSRF-Token", csrfGestor).send({
        nome: "Operador Financeiro",
        email: "fin@fechamento.local",
        perfil: "financeiro",
      });
      const agFin = request.agent(srv);
      const loginFin = await agFin
        .post("/api/v1/auth/login")
        .send({ email: "fin@fechamento.local", senha: resFin.body.senhaTemporaria });
      await agFin.post("/api/v1/auth/trocar-senha").set("X-CSRF-Token", loginFin.body.csrf).send({
        senhaAtual: resFin.body.senhaTemporaria,
        senhaNova: "SenhaFin!2026Valid",
      });
      const sessaoFin = await agFin.get("/api/v1/auth/sessao");
      const csrfFin = sessaoFin.body.csrf as string;

      // Setup cadastro e cobrança em 2026-04
      const p1 = await agGestor.post("/api/v1/pessoas").set("X-CSRF-Token", csrfGestor).send({
        tipo_pessoa: "PF",
        nome: "Proprietario Fechamento",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0080",
        papel_principal: "proprietario",
      });
      const propId = p1.body.id as number;

      const resImovel = await agGestor
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Fechamento",
          numero: "1",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: propId, cota_pb: 10000 }],
        });
      const imovelId = resImovel.body.id as number;

      const listas = await agGestor.get("/api/v1/listas/portais_origem");
      const portalId = (listas.body.dados[0]?.id as number | undefined) ?? 1;

      const resInq = await agGestor
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          tipo_pessoa: "PF",
          nome: "Inquilino Fechamento",
          cpf_cnpj: "39053344705",
          telefone: "(21) 99999-0081",
          papel_principal: "inquilino",
          dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
        });
      const inqId = resInq.body.id as number;

      const resCt = await agGestor
        .post("/api/v1/contratos")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          imovel_id: imovelId,
          inicio: "2026-01-01",
          fim: "2026-12-31",
          dia_vencimento: 10,
          aluguel_centavos: "100000",
          inquilinos: [{ pessoa_id: inqId, cota_pb: 10000 }],
        });
      const ctId = resCt.body.id as number;
      await agGestor
        .post(`/api/v1/contratos/${ctId}/ativar`)
        .set("X-CSRF-Token", csrfGestor)
        .send({});

      await agGestor
        .post("/api/v1/financeiro/competencias/2026-04/gerar-cobrancas")
        .set("X-CSRF-Token", csrfGestor)
        .send({});
      const listaAbr = await agGestor.get("/api/v1/financeiro/cobrancas?competencia=2026-04");
      const cobAbrId = listaAbr.body.dados[0].id as number;

      const resDesp = await agGestor
        .post("/api/v1/financeiro/despesas")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          imovel_id: imovelId,
          categoria: "taxa",
          descricao: "Taxa Abril",
          valor_centavos: "3000",
          vencimento: "2026-04-15",
          favorecido: "Prefeitura",
        });
      const despesaId = resDesp.body.id as number;

      // 1. Competência futura recusada
      const fecharFuturo = await agGestor
        .post("/api/v1/financeiro/fechamentos/2099-01/fechar")
        .set("X-CSRF-Token", csrfGestor)
        .send({});
      expect(fecharFuturo.status).toBe(422);

      // 2. Baixa paga sem repasse bloqueia fechamento (simulação inconsistente)
      await sql`
        UPDATE public.cobrancas SET status = 'paga' WHERE id = ${cobAbrId}
      `.execute(db);

      const simBloqueio = await agGestor.get("/api/v1/financeiro/fechamentos/2026-04/simulacao");
      expect(simBloqueio.status).toBe(200);
      expect(simBloqueio.body.pode_fechar).toBe(false);
      expect(
        simBloqueio.body.bloqueios.some(
          (b: { codigo: string }) => b.codigo === "COBRANCA_PAGA_SEM_REPASSE",
        ),
      ).toBe(true);

      const fecharBloq = await agGestor
        .post("/api/v1/financeiro/fechamentos/2026-04/fechar")
        .set("X-CSRF-Token", csrfGestor)
        .send({});
      expect(fecharBloq.status).toBe(422);

      // Restaura status para aberta e faz baixa real (que gera repasse)
      await sql`UPDATE public.cobrancas SET status = 'aberta' WHERE id = ${cobAbrId}`.execute(db);
      await agGestor
        .post(`/api/v1/financeiro/cobrancas/${cobAbrId}/baixas`)
        .set("X-CSRF-Token", csrfGestor)
        .send({ dataPagamento: "2026-04-10", valorPagoCentavos: "100000", forma: "pix" });

      // 2b. Repasse com previsão vencida bloqueia fechamento (A-3.1)
      const simRepasseVencido = await agGestor.get(
        "/api/v1/financeiro/fechamentos/2026-04/simulacao",
      );
      expect(
        simRepasseVencido.body.bloqueios.some(
          (b: { codigo: string }) => b.codigo === "REPASSE_VENCIDO_PENDENTE",
        ),
      ).toBe(true);

      const repassesAbr = await agGestor.get("/api/v1/financeiro/repasses?competencia=2026-04");
      const repasseId = repassesAbr.body.dados[0].id as number;
      await agGestor
        .post(`/api/v1/financeiro/repasses/${repasseId}/autorizar`)
        .set("X-CSRF-Token", csrfGestor)
        .send({});
      await agGestor
        .post(`/api/v1/financeiro/repasses/${repasseId}/transferir`)
        .set("X-CSRF-Token", csrfGestor)
        .send({ data_transferencia: "2026-04-17" });

      // 2c. Fechar com avisos (despesa aberta) sem justificativa é recusado (400 VALIDACAO)
      const fecharSemJust = await agGestor
        .post("/api/v1/financeiro/fechamentos/2026-04/fechar")
        .set("X-CSRF-Token", csrfGestor)
        .send({});
      expect(fecharSemJust.status).toBe(400);

      // 3. Fecha 2026-04 com sucesso informando justificativa
      const fecharOk = await agGestor
        .post("/api/v1/financeiro/fechamentos/2026-04/fechar")
        .set("X-CSRF-Token", csrfGestor)
        .send({ justificativa: "Despesa aberta será liquidada na próxima competência" });
      expect(fecharOk.status).toBe(200);
      expect(fecharOk.body.status).toBe("fechado");

      // API tentando criar despesa em 2026-04 recebe HTTP 423 MES_FECHADO
      const novaDespFechado = await agGestor
        .post("/api/v1/financeiro/despesas")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          imovel_id: imovelId,
          categoria: "agua",
          descricao: "Água pós fechamento",
          valor_centavos: "4000",
          vencimento: "2026-04-20",
          favorecido: "Águas",
        });
      expect(novaDespFechado.status).toBe(423);

      // Triggers SQL diretas falham com MES_FECHADO em cobrancas, despesas, razao e anexos ligados a despesa (C6)
      await expect(
        sql`UPDATE public.cobrancas SET observacoes = 'burla' WHERE id = ${cobAbrId}`.execute(db),
      ).rejects.toThrow(/MES_FECHADO/);

      await expect(
        sql`UPDATE public.despesas SET observacoes = 'burla' WHERE id = ${despesaId}`.execute(db),
      ).rejects.toThrow(/MES_FECHADO/);

      await expect(
        sql`
          INSERT INTO public.anexos (entidade_tipo, entidade_id, categoria, nome_original, mime, tamanho_bytes, drive_file_id)
          VALUES ('despesa', ${despesaId}, 'comprovante', 'nf.pdf', 'application/pdf', 100, 'drv-fechado-1')
        `.execute(db),
      ).rejects.toThrow(/MES_FECHADO/);

      // 4. Não-gestor (financeiro com gerenciar) NÃO reabre (403)
      const reabrirFin = await agFin
        .post("/api/v1/financeiro/fechamentos/2026-04/reabrir")
        .set("X-CSRF-Token", csrfFin)
        .send({ motivo: "Ajuste contábil autorizado" });
      expect(reabrirFin.status).toBe(403);

      // Motivo curto < 5 caracteres falha (400)
      const reabrirCurto = await agGestor
        .post("/api/v1/financeiro/fechamentos/2026-04/reabrir")
        .set("X-CSRF-Token", csrfGestor)
        .send({ motivo: "erro" });
      expect(reabrirCurto.status).toBe(400);

      // Gestor reabre com motivo válido -> grava linha 'ajuste' no razão e libera mês
      const reabrirOk = await agGestor
        .post("/api/v1/financeiro/fechamentos/2026-04/reabrir")
        .set("X-CSRF-Token", csrfGestor)
        .send({ motivo: "Lançamento de despesa de água pendente" });
      expect(reabrirOk.status).toBe(200);
      expect(reabrirOk.body.status).toBe("reaberto");

      const razaoAjuste = await agGestor.get("/api/v1/financeiro/razao?tipo=ajuste");
      expect(razaoAjuste.body.total).toBe(1);
      expect(razaoAjuste.body.dados[0].valor_centavos).toBe("0");

      // Agora despesa em 2026-04 volta a funcionar
      const despAposReabertura = await agGestor
        .post("/api/v1/financeiro/despesas")
        .set("X-CSRF-Token", csrfGestor)
        .send({
          imovel_id: imovelId,
          categoria: "agua",
          descricao: "Água após reabertura",
          valor_centavos: "4000",
          vencimento: "2026-04-20",
          favorecido: "Águas",
        });
      expect(despAposReabertura.status).toBe(201);
    } finally {
      await app.close();
    }
  });
});
