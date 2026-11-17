import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { ImoveisRepository } from "../../src/cadastros/imoveis/imoveis.repository.js";
import { PessoasRepository } from "../../src/cadastros/pessoas/pessoas.repository.js";
import { BuscaService } from "../../src/nucleo/busca/busca.service.js";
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

describe("2.7 — Fila de pendentes, conclusão, exclusão de elegíveis e busca por código", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("lista fila de pendentes, valida concluir, exclui pendente de indicadores/rodízio e busca código de todas entidades", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Pendentes",
      email: "gestor@pendentes.local",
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
        .send({ email: "gestor@pendentes.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      // 1. Cria proprietário regular, edifício, imóvel (troca código para gerar histórico) e placa
      const resProp = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Proprietário Regular",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0001",
        papel_principal: "proprietario",
      });
      expect(resProp.status).toBe(201);
      const propId = resProp.body.id as number;
      const propCodigo = resProp.body.codigo as string;

      const resEd = await ag
        .post("/api/v1/edificios")
        .set("X-CSRF-Token", csrf)
        .send({ nome: "Edifício Pendente", endereco: "Rua Laranjeiras, 10" });
      expect(resEd.status).toBe(201);
      const edCodigo = resEd.body.codigo as string;

      const resIm = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Av. Sete",
          numero: "100",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230-001",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: propId, cota_pb: 10000 }],
        });
      expect(resIm.status).toBe(201);
      const codigoAntigoImovel = resIm.body.codigo as string;

      // Troca tipo para casa -> gera novo código mantendo o antigo no histórico
      const resTrocaIm = await ag
        .patch(`/api/v1/imoveis/${resIm.body.id}`)
        .set("X-CSRF-Token", csrf)
        .send({ versao: 1, tipo_imovel: "casa" });
      expect(resTrocaIm.status).toBe(200);
      const codigoNovoImovel = resTrocaIm.body.codigo as string;
      expect(codigoNovoImovel).not.toBe(codigoAntigoImovel);

      const resPlaca = await ag.post("/api/v1/placas").set("X-CSRF-Token", csrf).send({
        altura_cm: 60,
        comprimento_cm: 90,
        material: "lona",
        pretensao: "alugue",
      });
      expect(resPlaca.status).toBe(201);
      const placaCodigo = resPlaca.body.codigo as string;

      // 2. Cria corretor PENDENTE (sem CPF e sem telefone) e imóvel PENDENTE
      const resCorretorPend = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Corretor Incompleto",
        papel_principal: "corretor",
        pendente: true,
      });
      expect(resCorretorPend.status).toBe(201);
      const corretorPendId = resCorretorPend.body.id as number;
      const corretorCodigo = resCorretorPend.body.codigo as string;

      const resImovelPend = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "loja",
          logradouro: "Rua Gavião",
          numero: "55",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230-100",
          pretensao: "locacao",
          finalidade: "comercial",
          local_chaves: "Portaria",
          pendente: true,
          proprietarios: [{ pessoa_id: propId, cota_pb: 10000 }],
        });
      expect(resImovelPend.status).toBe(201);
      const imovelPendId = resImovelPend.body.id as number;

      // Pendente aparece na busca global com selo pendente: true
      const buscaGlobal = await ag.get("/api/v1/busca?q=Corretor Incompleto");
      expect(buscaGlobal.status).toBe(200);
      expect(buscaGlobal.body.dados[0]).toMatchObject({
        entidade: "pessoa",
        codigo: corretorCodigo,
        pendente: true,
      });

      // Pendentes NÃO entram em consultas de elegíveis (rodízio / indicadores)
      const pessoasRepo = app.get(PessoasRepository);
      const imoveisRepo = app.get(ImoveisRepository);
      expect(await pessoasRepo.contarCorretoresElegiveisRodizio()).toBe(0);
      expect(await imoveisRepo.contarElegiveisIndicadores()).toBe(1);

      // Fila /cadastros/pendentes traz ambos
      const resFila = await ag.get("/api/v1/cadastros/pendentes");
      expect(resFila.status).toBe(200);
      expect(resFila.body.total).toBe(2);

      // Tentar concluir corretor ainda sem CPF/contato recusa 400
      const resConcluirFalha = await ag
        .post(`/api/v1/pessoas/${corretorPendId}/concluir`)
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(resConcluirFalha.status).toBe(400);
      expect(resConcluirFalha.body.erro.codigo).toBe("VALIDACAO");

      // Completa dados do corretor e conclui
      const resCompletaCorretor = await ag
        .patch(`/api/v1/pessoas/${corretorPendId}`)
        .set("X-CSRF-Token", csrf)
        .send({ versao: 1, cpf_cnpj: "39053344705", telefone: "(21) 99999-2002" });
      expect(resCompletaCorretor.status).toBe(200);

      const resConcluirPessoa = await ag
        .post(`/api/v1/pessoas/${corretorPendId}/concluir`)
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(resConcluirPessoa.status).toBe(200);
      expect(resConcluirPessoa.body.pendente).toBe(false);

      const resConcluirImovel = await ag
        .post(`/api/v1/imoveis/${imovelPendId}/concluir`)
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(resConcluirImovel.status).toBe(200);
      expect(resConcluirImovel.body.pendente).toBe(false);

      // Agora ambos saem da fila e passam a contar para rodízio e indicadores
      const resFilaApos = await ag.get("/api/v1/cadastros/pendentes");
      expect(resFilaApos.status).toBe(200);
      expect(resFilaApos.body.total).toBe(0);
      expect(await pessoasRepo.contarCorretoresElegiveisRodizio()).toBe(1);
      expect(await imoveisRepo.contarElegiveisIndicadores()).toBe(2);

      // 3. Busca por código encontra pessoa, edifício, imóvel (atual e antigo), placa, contrato e lead
      const buscaService = app.get(BuscaService);
      buscaService.registrarProvedor({
        entidade: "contrato",
        modulo: "cadastros",
        acao: "ler",
        buscar: async () => [],
        buscarPorCodigo: async (codigoUpper) =>
          codigoUpper === "CT0099"
            ? [
                {
                  entidade: "contrato",
                  id: "99",
                  codigo: "CT0099",
                  titulo: "Contrato CT0099 — Teste",
                  subtitulo: "Ativo",
                  documentoMascarado: null,
                  rota: "/contratos/99",
                },
              ]
            : [],
      });
      buscaService.registrarProvedor({
        entidade: "lead",
        modulo: "cadastros",
        acao: "ler",
        buscar: async () => [],
        buscarPorCodigo: async (codigoUpper) =>
          codigoUpper === "LD0077"
            ? [
                {
                  entidade: "lead",
                  id: "77",
                  codigo: "LD0077",
                  titulo: "Lead LD0077 — Teste",
                  subtitulo: "Novo",
                  documentoMascarado: null,
                  rota: "/comercial/leads/77",
                },
              ]
            : [],
      });

      const rPessoa = await ag.get(`/api/v1/cadastros/codigos/${propCodigo}`);
      expect(rPessoa.status).toBe(200);
      expect(rPessoa.body.dados[0]).toMatchObject({
        entidade: "pessoa",
        codigo: propCodigo,
        documentoMascarado: "***.***.247-**",
      });

      const rEd = await ag.get(`/api/v1/cadastros/codigos/${edCodigo}`);
      expect(rEd.body.dados[0]).toMatchObject({ entidade: "edificio", codigo: edCodigo });

      const rImAtual = await ag.get(`/api/v1/cadastros/codigos/${codigoNovoImovel}`);
      expect(rImAtual.body.dados[0]).toMatchObject({
        entidade: "imovel",
        codigo: codigoNovoImovel,
      });

      const rImAntigo = await ag.get(`/api/v1/cadastros/codigos/${codigoAntigoImovel}`);
      expect(rImAntigo.body.dados[0]).toMatchObject({
        entidade: "imovel",
        codigo: codigoNovoImovel,
      });

      const rPlaca = await ag.get(`/api/v1/cadastros/codigos/${placaCodigo.toLowerCase()}`);
      expect(rPlaca.body.dados[0]).toMatchObject({ entidade: "placa", codigo: placaCodigo });

      const rContrato = await ag.get("/api/v1/cadastros/codigos/CT0099");
      expect(rContrato.body.dados[0]).toMatchObject({
        entidade: "contrato",
        codigo: "CT0099",
      });

      const rLead = await ag.get("/api/v1/cadastros/codigos/LD0077");
      expect(rLead.body.dados[0]).toMatchObject({ entidade: "lead", codigo: "LD0077" });
    } finally {
      await app.close();
    }
  });
});
