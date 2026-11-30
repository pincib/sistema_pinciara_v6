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

describe("0012_placas — ciclo de vida, CHECK banco, versão 409, movimentos e mínimos", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("impõe CHECK estado/imóvel e datas no banco, move com trava de versão 409, grava movimentos append-only e gera faltantes", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Placas",
      email: "gestor@placas.local",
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
      const login = await agGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor@placas.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      // Cria imóvel via API com proprietário inline
      const resImovel = await agGestor
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "casa",
          logradouro: "Rua Fagundes Varela",
          numero: "10",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24210520",
          pretensao: "venda",
          finalidade: "residencial",
          locado: false,
          local_chaves: "Imobiliária",
          proprietarios: [
            {
              nova_pessoa: {
                tipo_pessoa: "PF",
                nome: "Dono Casa",
                cpf_cnpj: "52998224725",
                telefone: "(21) 99999-1111",
                papel_principal: "proprietario",
              },
              cota_pb: 10000,
            },
          ],
        });
      expect(resImovel.status).toBe(201);
      const imovelId = resImovel.body.id as number;

      // 1. CHECKs diretos no banco
      await expect(
        sql`
          INSERT INTO public.placas (codigo, altura_cm, comprimento_cm, material, pretensao, estado, imovel_id)
          VALUES ('PC99901', 60, 90, 'lona', 'alugue', 'utilizada', NULL)
        `.execute(db),
      ).rejects.toThrow(/chk_placas_estado_imovel/);

      await expect(
        sql`
          INSERT INTO public.placas (codigo, altura_cm, comprimento_cm, material, pretensao, estado, imovel_id)
          VALUES ('PC99902', 60, 90, 'lona', 'alugue', 'estoque', ${imovelId})
        `.execute(db),
      ).rejects.toThrow(/chk_placas_estado_imovel/);

      await expect(
        sql`
          INSERT INTO public.placas (codigo, altura_cm, comprimento_cm, material, pretensao, estado, imovel_id, data_instalacao, data_expiracao)
          VALUES ('PC99903', 60, 90, 'lona', 'alugue', 'utilizada', ${imovelId}, '2026-05-10', '2026-05-01')
        `.execute(db),
      ).rejects.toThrow(/chk_placas_datas_expiracao/);

      // 2. Cria placa via API -> nasce estoque e sem imóvel
      const resCriar = await agGestor.post("/api/v1/placas").set("X-CSRF-Token", csrf).send({
        altura_cm: 60,
        comprimento_cm: 90,
        material: "lona",
        pretensao: "alugue",
      });
      expect(resCriar.status).toBe(201);
      expect(resCriar.body.codigo).toBe("PC0001");
      expect(resCriar.body.estado).toBe("estoque");
      expect(resCriar.body.imovel_id).toBeNull();
      const placaId = resCriar.body.id as number;
      const v1 = resCriar.body.versao as number;

      // 3. Mover para utilizada exige imovelId
      const resUtilSemImovel = await agGestor
        .post(`/api/v1/placas/${placaId}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({ paraEstado: "utilizada", versao: v1 });
      expect(resUtilSemImovel.status).toBe(400);

      const resMoverUtil = await agGestor
        .post(`/api/v1/placas/${placaId}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({
          paraEstado: "utilizada",
          imovelId,
          versao: v1,
          data_instalacao: "2026-06-01",
          data_expiracao: "2026-09-01",
        });
      expect(resMoverUtil.status).toBe(200);
      expect(resMoverUtil.body.estado).toBe("utilizada");
      expect(resMoverUtil.body.imovel_id).toBe(imovelId);
      const v2 = resMoverUtil.body.versao as number;
      expect(v2).toBeGreaterThan(v1);

      // Listagem de placas do imóvel retorna PC00001
      const resImovelPlacas = await agGestor.get(`/api/v1/imoveis/${imovelId}/placas`);
      expect(resImovelPlacas.status).toBe(200);
      expect(resImovelPlacas.body.dados).toHaveLength(1);

      // 4. Mover com versão antiga -> 409 CONFLITO_VERSAO
      const resVersaoAntiga = await agGestor
        .post(`/api/v1/placas/${placaId}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({ paraEstado: "estoque", versao: v1 });
      expect(resVersaoAntiga.status).toBe(409);
      expect(resVersaoAntiga.body.erro.codigo).toBe("CONFLITO_VERSAO");

      // Pode criar placa diretamente como utilizada (exigindo imóvel) ou manutenção
      const resCriarUtilSemImovel = await agGestor
        .post("/api/v1/placas")
        .set("X-CSRF-Token", csrf)
        .send({
          altura_cm: 60,
          comprimento_cm: 90,
          material: "lona",
          pretensao: "alugue",
          estado_inicial: "utilizada",
        });
      expect(resCriarUtilSemImovel.status).toBe(400);

      const resCriarUtil = await agGestor.post("/api/v1/placas").set("X-CSRF-Token", csrf).send({
        altura_cm: 60,
        comprimento_cm: 90,
        material: "adesivo",
        pretensao: "compre",
        estado_inicial: "utilizada",
        imovel_id: imovelId,
      });
      expect(resCriarUtil.status).toBe(201);
      expect(resCriarUtil.body.estado).toBe("utilizada");
      expect(resCriarUtil.body.imovel_id).toBe(imovelId);
      const placaUtilizadaId = resCriarUtil.body.id as number;

      // Pode mandar placa utilizada para lixeira (desvinculando do imóvel)
      const resDelUtilizada = await agGestor
        .delete(`/api/v1/placas/${placaUtilizadaId}`)
        .set("X-CSRF-Token", csrf);
      expect(resDelUtilizada.status).toBe(204);

      const resImovelPlacasAposDel = await agGestor.get(`/api/v1/imoveis/${imovelId}/placas`);
      expect(resImovelPlacasAposDel.status).toBe(200);
      expect(resImovelPlacasAposDel.body.dados).toHaveLength(1);
      expect(resImovelPlacasAposDel.body.dados[0].id).toBe(placaId);

      // Move de volta para estoque (limpa imovel_id)
      const resMoverEstoque = await agGestor
        .post(`/api/v1/placas/${placaId}/mover`)
        .set("X-CSRF-Token", csrf)
        .send({ paraEstado: "estoque", versao: v2, data_remocao: "2026-07-01" });
      expect(resMoverEstoque.status).toBe(200);
      expect(resMoverEstoque.body.imovel_id).toBeNull();

      // Movimentos gravados (inicial + utilizada + estoque = 3) e append-only no banco
      const resMov = await agGestor.get(`/api/v1/placas/${placaId}/movimentos`);
      expect(resMov.status).toBe(200);
      expect(resMov.body.dados).toHaveLength(3);

      await expect(
        sql`UPDATE public.placa_movimentos SET para_estado = 'manutencao' WHERE placa_id = ${placaId}`.execute(
          db,
        ),
      ).rejects.toThrow(/REGRA_NEGOCIO/);

      // 5. Mínimos e criação de faltantes (temos 1 placa lona 60x90 em estoque; mínimo 3 -> cria 2 a_fazer)
      const resPutMin = await agGestor
        .put("/api/v1/placas/minimos")
        .set("X-CSRF-Token", csrf)
        .send({
          itens: [
            {
              material: "lona",
              altura_cm: 60,
              comprimento_cm: 90,
              pretensao: "alugue",
              quantidade_minima: 3,
            },
          ],
        });
      expect(resPutMin.status).toBe(200);

      const resCriarFaltantes = await agGestor
        .post("/api/v1/placas/minimos/criar-faltantes")
        .set("X-CSRF-Token", csrf);
      expect(resCriarFaltantes.status).toBe(200);
      expect(resCriarFaltantes.body.criadas).toHaveLength(2);
      expect(resCriarFaltantes.body.criadas[0].estado).toBe("a_fazer");

      // Segunda execução não cria duplicado
      const resSegunda = await agGestor
        .post("/api/v1/placas/minimos/criar-faltantes")
        .set("X-CSRF-Token", csrf);
      expect(resSegunda.status).toBe(200);
      expect(resSegunda.body.criadas).toHaveLength(0);
    } finally {
      await app.close();
    }
  });
});
