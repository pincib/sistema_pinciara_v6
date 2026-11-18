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

describe("6.6 — WhatsApp por link (sem envio), modelo versionado, restauração original e registro", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("gera URL wa.me codificada, versiona modelo followup, restaura original e registra contato sugerindo follow-up", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor WA",
      email: "gestor@wa.local",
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
        .send({ email: "gestor@wa.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      const prop = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Prop WA",
        cpf_cnpj: "52998224725",
        telefone: "(21) 99999-0060",
        papel_principal: "proprietario",
      });
      const cor = await ag.post("/api/v1/pessoas").set("X-CSRF-Token", csrf).send({
        tipo_pessoa: "PF",
        nome: "Cor WA",
        cpf_cnpj: "39053344705",
        telefone: "(21) 99999-0061",
        papel_principal: "corretor",
      });
      const imov = await ag
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Gavião",
          numero: "12",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24230000",
          pretensao: "locacao",
          finalidade: "residencial",
          local_chaves: "Imobiliária",
          proprietarios: [{ pessoa_id: prop.body.id, cota_pb: 10000 }],
        });
      const listas = await ag.get("/api/v1/listas/portais_origem");
      const portalId = listas.body.dados[0].id as number;

      const lead = await ag
        .post("/api/v1/leads")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_registro: "lead",
          nome: "Ana Cláudia",
          telefone: "(21) 98888-7766",
          portal_origem_id: portalId,
          corretor_id: cor.body.id,
          imoveis: [{ imovel_id: imov.body.id, prioridade: 1 }],
        });
      const leadId = lead.body.id as number;

      // 1. Consulta modelo inicial
      const modIni = await ag.get("/api/v1/comercial/modelos/followup");
      expect(modIni.status).toBe(200);
      expect(modIni.body.chave).toBe("followup_lead");
      expect(modIni.body.versao).toBe(1);
      const textoOriginal = modIni.body.texto_original as string;

      // 2. Gera link wa.me com modelo padrão
      const wa1 = await ag.get(`/api/v1/leads/${leadId}/whatsapp`);
      expect(wa1.status).toBe(200);
      expect(wa1.body.telefone_wa).toBe("5521988887766");
      expect(wa1.body.url).toMatch(/^https:\/\/wa\.me\/5521988887766\?text=/);
      expect(wa1.body.mensagem).toContain("Ana Cláudia");
      expect(wa1.body.url).toContain("%0A");

      // 3. Editar modelo cria versão 2
      const modEdit = await ag
        .put("/api/v1/comercial/modelos/followup")
        .set("X-CSRF-Token", csrf)
        .send({ texto: "Oi {{nome}}!\nVisita confirmada em {{imovel}}?" });
      expect(modEdit.status).toBe(200);
      expect(modEdit.body.versao).toBe(2);
      expect(modEdit.body.historico).toHaveLength(2);
      expect(modEdit.body.texto_original).toBe(textoOriginal);

      // 4. Restaurar volta ao texto original criando versão 3 preservando histórico
      const modRest = await ag
        .put("/api/v1/comercial/modelos/followup")
        .set("X-CSRF-Token", csrf)
        .send({ restaurar_original: true });
      expect(modRest.status).toBe(200);
      expect(modRest.body.versao).toBe(3);
      expect(modRest.body.texto).toBe(textoOriginal);
      expect(modRest.body.historico).toHaveLength(3);

      // 5. Registrar envio manual pelo WhatsApp atualiza interação/SLA e sugere follow-up
      const reg = await ag
        .post(`/api/v1/leads/${leadId}/whatsapp/registro`)
        .set("X-CSRF-Token", csrf)
        .send({ resultado: "Enviou saudação inicial pelo WhatsApp" });
      expect(reg.status).toBe(201);
      expect(reg.body.interacao.canal).toBe("whatsapp");
      expect(reg.body.lead.status_sla).toBe("cumprido");
      expect(reg.body.lead.data_primeiro_contato).toBeTruthy();
      expect(reg.body.sugestao_followup.tipo).toBe("whatsapp");
      expect(reg.body.sugestao_followup.data_agendada).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    } finally {
      await app.close();
    }
  });
});
