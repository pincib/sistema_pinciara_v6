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

describe("0011_imovel_proprietarios — trigger DEFERRABLE, criação inline e concorrência", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("impede imóvel sem proprietário ou soma != 10000 no COMMIT, suporta criação inline e garante integridade sob concorrência", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Cotas",
      email: "gestor@cotas.local",
      senha: "SenhaGestor!2026",
    });

    const pessoaExtra = await db
      .insertInto("pessoas")
      .values({
        codigo: "PO90001",
        tipo_pessoa: "PF",
        nome: "Segundo Proprietário",
        cpf_cnpj: "39053344705",
        telefone: "5521999998888",
        email: null,
        papel_principal: "proprietario",
        pendente: false,
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    await db
      .insertInto("pessoa_papeis")
      .values({ pessoa_id: pessoaExtra.id, papel: "proprietario" })
      .execute();
    await db
      .insertInto("pessoa_proprietario")
      .values({
        pessoa_id: pessoaExtra.id,
        pix_chave: null,
        banco: null,
        agencia: null,
        conta: null,
        dia_repasse: null,
      })
      .execute();

    const pessoaExtra2 = await db
      .insertInto("pessoas")
      .values({
        codigo: "PO90002",
        tipo_pessoa: "PF",
        nome: "Terceiro Proprietário",
        cpf_cnpj: "98765432100",
        telefone: "5521999997777",
        email: null,
        papel_principal: "proprietario",
        pendente: false,
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    await db
      .insertInto("pessoa_papeis")
      .values({ pessoa_id: pessoaExtra2.id, papel: "proprietario" })
      .execute();
    await db
      .insertInto("pessoa_proprietario")
      .values({
        pessoa_id: pessoaExtra2.id,
        pix_chave: null,
        banco: null,
        agencia: null,
        conta: null,
        dia_repasse: null,
      })
      .execute();

    // 1. COMMIT real no SQL sem proprietário falha
    await expect(
      db.transaction().execute(async (tx) => {
        await sql`
          INSERT INTO public.imoveis (
            codigo, tipo_imovel, logradouro, numero, cidade, estado, cep,
            pretensao, finalidade, locado, local_chaves
          )
          VALUES ('AP88801', 'apartamento', 'Rua Teste', '1', 'Niterói', 'RJ', '24220000',
                  'locacao', 'residencial', false, 'Cofre')
        `.execute(tx);
      }),
    ).rejects.toThrow(/COTAS_NAO_SOMAM_100/);

    // 2. COMMIT real no SQL com soma 9999 falha
    await expect(
      db.transaction().execute(async (tx) => {
        const im = await sql<{ id: number }>`
          INSERT INTO public.imoveis (
            codigo, tipo_imovel, logradouro, numero, cidade, estado, cep,
            pretensao, finalidade, locado, local_chaves
          )
          VALUES ('AP88802', 'apartamento', 'Rua Teste', '2', 'Niterói', 'RJ', '24220000',
                  'locacao', 'residencial', false, 'Cofre')
          RETURNING id
        `.execute(tx);
        await sql`
          INSERT INTO public.imovel_proprietarios (imovel_id, pessoa_id, cota_pb, ativo)
          VALUES (${im.rows[0]?.id ?? 0}, ${pessoaExtra.id}, 9999, true)
        `.execute(tx);
      }),
    ).rejects.toThrow(/COTAS_NAO_SOMAM_100/);

    // 3. COMMIT real no SQL com soma 10001 falha
    await expect(
      db.transaction().execute(async (tx) => {
        const im = await sql<{ id: number }>`
          INSERT INTO public.imoveis (
            codigo, tipo_imovel, logradouro, numero, cidade, estado, cep,
            pretensao, finalidade, locado, local_chaves
          )
          VALUES ('AP88803', 'apartamento', 'Rua Teste', '3', 'Niterói', 'RJ', '24220000',
                  'locacao', 'residencial', false, 'Cofre')
          RETURNING id
        `.execute(tx);
        const imId = im.rows[0]?.id ?? 0;
        await sql`
          INSERT INTO public.imovel_proprietarios (imovel_id, pessoa_id, cota_pb, ativo)
          VALUES (${imId}, ${pessoaExtra.id}, 10000, true),
                 (${imId}, ${pessoaExtra2.id}, 1, true)
        `.execute(tx);
      }),
    ).rejects.toThrow(/COTAS_NAO_SOMAM_100/);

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
        .send({ email: "gestor@cotas.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      // 4. Criação inline de imóvel com novo proprietário na mesma transação
      const resInline = await agGestor
        .post("/api/v1/imoveis")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_imovel: "apartamento",
          logradouro: "Rua Nóbrega",
          numero: "50",
          cidade: "Niterói",
          estado: "RJ",
          cep: "24220-320",
          pretensao: "locacao",
          finalidade: "residencial",
          locado: false,
          local_chaves: "Imobiliária",
          proprietarios: [
            {
              nova_pessoa: {
                tipo_pessoa: "PF",
                nome: "Primeiro Proprietário Inline",
                cpf_cnpj: "52998224725",
                telefone: "(21) 98888-1111",
                papel_principal: "proprietario",
              },
              cota_pb: 10000,
            },
          ],
        });
      expect(resInline.status).toBe(201);
      expect(resInline.body.proprietarios).toHaveLength(1);
      expect(resInline.body.proprietarios[0].cota_pb).toBe(10000);
      const imovelId = resInline.body.id as number;
      const inlinePropId = resInline.body.proprietarios[0].pessoa_id as number;

      // 5. PUT /imoveis/:id/proprietarios recusa soma 9999 e aceita 7000 + 3000
      const resSomaErrada = await agGestor
        .put(`/api/v1/imoveis/${imovelId}/proprietarios`)
        .set("X-CSRF-Token", csrf)
        .send({
          proprietarios: [
            { pessoa_id: inlinePropId, cota_pb: 7000 },
            { pessoa_id: pessoaExtra.id, cota_pb: 2999 },
          ],
        });
      expect(resSomaErrada.status).toBe(422);

      const resPutOk = await agGestor
        .put(`/api/v1/imoveis/${imovelId}/proprietarios`)
        .set("X-CSRF-Token", csrf)
        .send({
          proprietarios: [
            { pessoa_id: inlinePropId, cota_pb: 7000 },
            { pessoa_id: pessoaExtra.id, cota_pb: 3000 },
          ],
        });
      expect(resPutOk.status).toBe(200);
      expect(resPutOk.body.proprietarios).toHaveLength(2);

      // Proprietário vinculado a imóvel não pode ser excluído (409 DEPENDENCIA)
      const resDelProp = await agGestor
        .delete(`/api/v1/pessoas/${inlinePropId}`)
        .set("X-CSRF-Token", csrf);
      expect(resDelProp.status).toBe(409);
      expect(resDelProp.body.erro.codigo).toBe("DEPENDENCIA");

      // 6. Teste de concorrência real: duas atualizações simultâneas em PUT /proprietarios nunca deixam soma divergir de 10000
      const [c1, c2] = await Promise.all([
        agGestor
          .put(`/api/v1/imoveis/${imovelId}/proprietarios`)
          .set("X-CSRF-Token", csrf)
          .send({
            proprietarios: [
              { pessoa_id: inlinePropId, cota_pb: 6000 },
              { pessoa_id: pessoaExtra.id, cota_pb: 4000 },
            ],
          }),
        agGestor
          .put(`/api/v1/imoveis/${imovelId}/proprietarios`)
          .set("X-CSRF-Token", csrf)
          .send({
            proprietarios: [
              { pessoa_id: inlinePropId, cota_pb: 5000 },
              { pessoa_id: pessoaExtra.id, cota_pb: 5000 },
            ],
          }),
      ]);
      expect([c1.status, c2.status]).toEqual([200, 200]);

      const somaFinal = await sql<{ soma: bigint }>`
        SELECT coalesce(sum(cota_pb), 0)::bigint AS soma
        FROM public.imovel_proprietarios
        WHERE imovel_id = ${imovelId} AND ativo = true
      `.execute(db);
      expect(somaFinal.rows[0]?.soma).toBe(10000n);
    } finally {
      await app.close();
    }
  });
});
