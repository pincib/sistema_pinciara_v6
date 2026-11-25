import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { AnexosVoterService } from "../../src/anexos/anexos.voter.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { LeadPolicy } from "../../src/comercial/lead.policy.js";
import { FechamentosService } from "../../src/financeiro/fechamentos/fechamentos.service.js";
import { verificarCadeiaRazao } from "../../src/financeiro/razao/razao.hash.js";
import { RazaoService } from "../../src/financeiro/razao/razao.service.js";
import { ModulosRegistryService } from "../../src/nucleo/modulos.registry.js";
import { criarPrimeiroGestor } from "../../src/nucleo/usuarios/criar-gestor.js";
import { KanbanService } from "../../src/produtividade/kanban/kanban.service.js";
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

describe("Onda 1 — Segurança, financeiro, razão paginado e Kanban 0049", () => {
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

  it("valida A-2.1 (IDOR anexos), A-2.2 (LeadPolicy), A-3.1 (bloqueios), A-3.3 (razão paginado), A-5.1 (auditoria módulo) e A-5.2/A-1.2 (Kanban)", async () => {
    const gestor = await criarPrimeiroGestor(db, {
      nome: "Gestor Onda 1",
      email: "gestor@onda1.local",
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
        .send({ email: "gestor@onda1.local", senha: "SenhaGestor!2026" });
      const csrf = loginGestor.body.csrf as string;

      await agGestor
        .put("/api/v1/perfis/matriz")
        .set("X-CSRF-Token", csrf)
        .send({
          itens: [
            { perfil: "administrativo", modulo: "comercial", acao: "escrever", permitido: true },
          ],
        });

      // Cria 2 usuários comerciais
      const uCorretorA = (
        await agGestor.post("/api/v1/usuarios").set("X-CSRF-Token", csrf).send({
          nome: "Corretor A",
          email: "corretora@onda1.local",
          perfil: "administrativo",
        })
      ).body.usuario as { id: number };

      const uInvasor = (
        await agGestor.post("/api/v1/usuarios").set("X-CSRF-Token", csrf).send({
          nome: "Invasor",
          email: "invasor@onda1.local",
          perfil: "administrativo",
        })
      ).body.usuario as { id: number };

      // Cria proprietário (id 1), corretor A vinculado a uCorretorA (id 2), corretor sem usuario_id com mesmo email do invasor (id 3)
      const propId = (
        await agGestor.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
          tipo_pessoa: "PF",
          nome: "Proprietário Onda 1",
          cpf_cnpj: "52998224725",
          telefone: "(21) 99999-0010",
          papel_principal: "proprietario",
        })
      ).body.id as number;

      const pCorretorAId = (
        await agGestor
          .post("/api/v1/pessoas")
          .set("X-CSRF-Token", csrf)
          .send({
            tipo_pessoa: "PF",
            nome: "Pessoa Corretor A",
            cpf_cnpj: "39053344705",
            telefone: "(21) 99999-0011",
            email: "corretora@onda1.local",
            papel_principal: "corretor",
            dados_corretor: { usuario_id: uCorretorA.id },
          })
      ).body.id as number;

      await agGestor.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Corretor Sem Usuario",
        cpf_cnpj: "11144477735",
        telefone: "(21) 99999-0012",
        email: "invasor@onda1.local",
        papel_principal: "corretor",
        dados_corretor: {},
      });

      const imovelId = (
        await agGestor
          .post("/api/v1/imoveis")
          .set("X-CSRF-Token", csrf)
          .send({
            tipo_imovel: "apartamento",
            logradouro: "Rua Onda 1",
            numero: "10",
            cidade: "Niterói",
            estado: "RJ",
            cep: "24230000",
            pretensao: "locacao",
            finalidade: "residencial",
            local_chaves: "Imobiliária",
            proprietarios: [{ pessoa_id: propId, cota_pb: 10000 }],
          })
      ).body.id as number;

      const listas = await agGestor.get("/api/v1/listas/portais_origem");
      const portalId = (listas.body.dados[0]?.id as number | undefined) ?? 1;

      const leadAId = (
        await agGestor
          .post("/api/v1/leads")
          .set("X-CSRF-Token", csrf)
          .send({
            tipo_registro: "lead",
            nome: "Lead A",
            telefone: "(21) 99999-0020",
            portal_origem_id: portalId,
            corretor_id: pCorretorAId,
            imoveis: [{ imovel_id: imovelId, prioridade: 1 }],
          })
      ).body.id as number;

      const inqId = (
        await agGestor
          .post("/api/v1/pessoas")
          .set("X-CSRF-Token", csrf)
          .send({
            tipo_pessoa: "PF",
            nome: "Inquilino Onda 1",
            cpf_cnpj: "98765432100",
            telefone: "(21) 99999-0013",
            papel_principal: "inquilino",
            dados_inquilino: { imovel_referencia_id: imovelId, portal_origem_id: portalId },
          })
      ).body.id as number;

      const contratoId = (
        await agGestor
          .post("/api/v1/contratos")
          .set("X-CSRF-Token", csrf)
          .send({
            imovel_id: imovelId,
            inicio: "2026-01-01",
            fim: "2026-12-31",
            dia_vencimento: 10,
            aluguel_centavos: "100000",
            inquilinos: [{ pessoa_id: inqId, cota_pb: 10000 }],
          })
      ).body.id as number;
      await agGestor
        .post(`/api/v1/contratos/${contratoId}/ativar`)
        .set("X-CSRF-Token", csrf)
        .send({});

      const voter = modulo.get(AnexosVoterService);
      const leadPolicy = modulo.get(LeadPolicy);
      const modulos = modulo.get(ModulosRegistryService);
      const kanban = modulo.get(KanbanService);
      const razao = modulo.get(RazaoService);
      const fechamentos = modulo.get(FechamentosService);

      // A-2.1: Corretor A consegue escrever anexo no próprio lead (mesmo usuarioId !== pessoas.id)
      await expect(
        voter.exigirAcessoEntidadeDona({
          entidadeTipo: "lead",
          entidadeId: leadAId,
          acao: "escrever",
          usuarioId: uCorretorA.id,
          perfil: "administrativo",
          verificarExistenciaEntidade: true,
        }),
      ).resolves.toBeUndefined();

      // A-2.1: Outro usuário (uInvasor) é bloqueado em anexo do lead A
      await expect(
        voter.exigirAcessoEntidadeDona({
          entidadeTipo: "lead",
          entidadeId: leadAId,
          acao: "escrever",
          usuarioId: uInvasor.id,
          perfil: "administrativo",
          verificarExistenciaEntidade: true,
        }),
      ).rejects.toMatchObject({ codigo: "SEM_PERMISSAO" });

      // A-2.2: LeadPolicy não vincula por e-mail quando usuario_id IS NULL e é fail-closed
      await db.transaction().execute(async (tx) => {
        const corretoresInvasor = await leadPolicy.listarCorretoresDoUsuario(
          uInvasor.id,
          "invasor@onda1.local",
          tx,
        );
        expect(corretoresInvasor).toEqual([]);

        await expect(
          leadPolicy.exigirPermissaoEscritaLead({}, pCorretorAId, tx),
        ).rejects.toMatchObject({ codigo: "SEM_PERMISSAO" });
      });

      // A-5.1: desativar/ativar módulo grava auditoria na mesma transação
      await modulos.desativar("ajuda", { usuarioId: gestor.id, ip: "127.0.0.1" });
      await modulos.ativar("ajuda", { usuarioId: gestor.id, ip: "127.0.0.1" });
      const auditsModulo = await db
        .selectFrom("auditoria")
        .select(["antes", "depois"])
        .where("entidade", "=", "modulo")
        .where("entidade_id", "=", "ajuda")
        .execute();
      expect(auditsModulo).toHaveLength(2);

      // A-1.2 / A-4.2 / A-5.2: Kanban contrato_id + soft delete com auditoria 'antes'
      const quadro = await kanban.criarQuadro(
        { nome: "Quadro Onda 1", tipo: "tarefas" },
        { usuarioId: gestor.id, perfil: "gestor", ip: "127.0.0.1" },
      );
      const col = await kanban.criarColuna(
        quadro.id,
        { nome: "A fazer" },
        { usuarioId: gestor.id, perfil: "gestor", ip: "127.0.0.1" },
      );
      const card = await kanban.criarCard(
        quadro.id,
        {
          coluna_id: col.id,
          titulo: "Card com Contrato",
          prioridade: "media",
          contrato_id: contratoId,
          campos: {},
        },
        { usuarioId: gestor.id, perfil: "gestor", ip: "127.0.0.1" },
      );
      expect(card.contrato_id).toBe(contratoId);

      await kanban.removerQuadro(quadro.id, {
        usuarioId: gestor.id,
        perfil: "gestor",
        ip: "127.0.0.1",
      });
      const quadroDb = await db
        .selectFrom("kanban_quadros")
        .select(["id", "deletado_em"])
        .where("id", "=", quadro.id)
        .executeTakeFirst();
      expect(quadroDb?.deletado_em).not.toBeNull();
      const auditQuadro = await db
        .selectFrom("auditoria")
        .select("antes")
        .where("entidade", "=", "kanban_quadro")
        .where("acao", "=", "apagar")
        .executeTakeFirst();
      expect(auditQuadro?.antes).toMatchObject({ nome: "Quadro Onda 1" });

      // A-3.1: CONTRATO_ATIVO_SEM_COBRANCA bloqueia fechamento de 2026-04
      const simSemCob = await fechamentos.simular("2026-04");
      expect(simSemCob.bloqueios.some((b) => b.codigo === "CONTRATO_ATIVO_SEM_COBRANCA")).toBe(
        true,
      );

      // A-3.3: verificarCadeiaRazao paginado com lote pequeno (2)
      await db.transaction().execute(async (tx) => {
        for (let i = 1; i <= 5; i++) {
          await razao.registrar(tx, {
            data: "2026-04-10",
            competencia: "2026-04",
            tipo: "ajuste",
            categoria: "teste",
            valor_centavos: 100n,
          });
        }
      });
      const verif = await verificarCadeiaRazao(db, 2);
      expect(verif.integra).toBe(true);
      expect(verif.total).toBe(5);
      expect(verif.saldo_final_centavos).toBe("500");
    } finally {
      await app.close();
    }
  });
});
