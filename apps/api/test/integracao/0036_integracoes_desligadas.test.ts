import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { AdaptadoresDesligados } from "../../src/integracoes/desligado.adapter.js";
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

describe("5.3 — Integrações desligadas (contratos, adapters sem rede, HTTP 503 DESLIGADO)", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("lista integrações desligadas, retorna 503 DESLIGADO no teste, nunca tenta rede nem usa verbos de sucesso", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Integracoes",
      email: "gestor@integracoes.local",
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

    const fetchSpy = vi.spyOn(globalThis, "fetch");

    try {
      const srv = app.getHttpServer();
      const ag = request.agent(srv);
      const login = await ag
        .post("/api/v1/auth/login")
        .send({ email: "gestor@integracoes.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      // Cria usuário não-gestor para validar restrição de acesso
      const resFin = await ag.post("/api/v1/usuarios").set("X-CSRF-Token", csrf).send({
        nome: "User Fin",
        email: "fin@integracoes.local",
        perfil: "financeiro",
      });
      const agFin = request.agent(srv);
      const loginFin = await agFin
        .post("/api/v1/auth/login")
        .send({ email: "fin@integracoes.local", senha: resFin.body.senhaTemporaria });
      await agFin.post("/api/v1/auth/trocar-senha").set("X-CSRF-Token", loginFin.body.csrf).send({
        senhaAtual: resFin.body.senhaTemporaria,
        senhaNova: "SenhaFin!2026Valid",
      });

      expect((await agFin.get("/api/v1/integracoes")).status).toBe(403);

      // Gestor consulta lista de integrações desligadas
      const lista = await ag.get("/api/v1/integracoes");
      expect(lista.status).toBe(200);
      expect(lista.body.dados).toHaveLength(5);
      for (const item of lista.body.dados as Array<{
        status: string;
        afirmaEnvio: boolean;
        motivo: string;
      }>) {
        expect(item.status).toBe("Desligado");
        expect(item.afirmaEnvio).toBe(false);
        expect(item.motivo.length).toBeGreaterThan(5);
      }
      expect(JSON.stringify(lista.body)).not.toMatch(/enviado|emitido|transmitido/i);

      // Teste por nome retorna 503 DESLIGADO sem jamais afirmar envio/emissão/transmissão
      for (const nome of ["boleto_pix", "nfse", "whatsapp_api", "assinatura", "portais"]) {
        const resTeste = await ag
          .post(`/api/v1/integracoes/${nome}/teste`)
          .set("X-CSRF-Token", csrf)
          .send({});
        expect(resTeste.status).toBe(503);
        expect(resTeste.body.erro.codigo).toBe("DESLIGADO");
        expect(JSON.stringify(resTeste.body)).not.toMatch(/enviado|emitido|transmitido/i);
      }

      const desconhecida = await ag
        .post("/api/v1/integracoes/nao_existe/teste")
        .set("X-CSRF-Token", csrf)
        .send({});
      expect(desconhecida.status).toBe(404);

      // Chamada direta aos adapters não faz nenhuma requisição de rede
      const adapter = app.get(AdaptadoresDesligados);
      const resBoleto = await adapter.emitirCobranca({ cobrancaId: 1 });
      const resNfse = await adapter.emitirNotaFiscal({ competencia: "2026-04" });
      const resZap = await adapter.enviarMensagemApi({ telefone: "5521999990000" });
      const resAss = await adapter.solicitarAssinatura({ contratoId: 1 });
      const resPortal = await adapter.sincronizarImovel({ imovelId: 1 });
      for (const r of [resBoleto, resNfse, resZap, resAss, resPortal]) {
        expect(r.status).toBe("Desligado");
        expect(r.afirmaEnvio).toBe(false);
        expect(JSON.stringify(r)).not.toMatch(/enviado|emitido|transmitido/i);
      }

      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
      await app.close();
    }
  });
});
