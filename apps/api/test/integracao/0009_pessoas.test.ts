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

describe("0009_pessoas — pessoas com múltiplos papéis, CPF/CNPJ, DDI 55 e código automático", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("cria pessoa com papéis múltiplos, gera código imutável, recusa CPF duplicado e exige imóvel para inquilino", async () => {
    await criarPrimeiroGestor(db, {
      nome: "Gestor Cadastros",
      email: "gestor@cadastros.local",
      senha: "SenhaGestor!2026",
    });

    const portal = await db
      .selectFrom("listas_sistema")
      .select("id")
      .where("lista", "=", "portais_origem")
      .where("codigo", "=", "zap")
      .executeTakeFirstOrThrow();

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
        .send({ email: "gestor@cadastros.local", senha: "SenhaGestor!2026" });
      const csrf = login.body.csrf as string;

      // 1. Papel inquilino sem imóvel de referência é recusado
      const resInqSemImovel = await agGestor
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "Inquilino Incompleto",
          cpf_cnpj: "52998224725",
          telefone: "(21) 98888-7777",
          papel_principal: "inquilino",
          papeis: ["inquilino"],
          dados_inquilino: {
            portal_origem_id: portal.id,
          },
        });
      expect(resInqSemImovel.status).toBe(400);

      // 2. Cria pessoa com papéis proprietario + prestador simultâneos (e depois adiciona inquilino se quiser)
      const resCriar = await agGestor
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "Mariana Proprietária",
          cpf_cnpj: "529.982.247-25",
          telefone: "(21) 99988-7766",
          email: "MARIANA@EXEMPLO.LOCAL",
          papel_principal: "proprietario",
          papeis: ["proprietario", "prestador"],
          dados_proprietario: {
            pix_chave: "mariana@pix.local",
            dia_repasse: 10,
          },
          dados_prestador: {
            servico_prestado: "Elétrica",
          },
        });
      expect(resCriar.status).toBe(201);
      expect(resCriar.body.codigo).toBe("PO00001");
      expect(resCriar.body.cpf_cnpj).toBe("52998224725");
      expect(resCriar.body.telefone).toBe("5521999887766");
      expect(resCriar.body.email).toBe("mariana@exemplo.local");
      expect(resCriar.body.papeis).toEqual(expect.arrayContaining(["proprietario", "prestador"]));
      const pessoaId = resCriar.body.id as number;

      // Código é imutável mesmo no banco (trigger) e em PATCH
      await expect(
        sql`UPDATE public.pessoas SET codigo = 'PO99999' WHERE id = ${pessoaId}`.execute(db),
      ).rejects.toThrow();

      // 3. CPF duplicado é recusado
      const resCpfDuplicado = await agGestor
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "Outra Pessoa",
          cpf_cnpj: "52998224725",
          telefone: "(21) 97777-6666",
          papel_principal: "fiador",
          papeis: ["fiador"],
        });
      expect(resCpfDuplicado.status).toBe(422);

      // 4. Avaliação de prestador nota 1..5 funciona, nota fora falha, e avaliação para quem não é prestador falha
      const resAval = await agGestor
        .post(`/api/v1/pessoas/${pessoaId}/avaliacoes`)
        .set("X-CSRF-Token", csrf)
        .send({ nota: 5, comentario: "Excelente atendimento" });
      expect(resAval.status).toBe(201);
      expect(resAval.body.nota).toBe(5);

      const resAvalInvalida = await agGestor
        .post(`/api/v1/pessoas/${pessoaId}/avaliacoes`)
        .set("X-CSRF-Token", csrf)
        .send({ nota: 6 });
      expect(resAvalInvalida.status).toBe(400);

      // 5. Cria segundo cadastro (corretor) e tenta avaliar como prestador -> recusado
      const resCorretor = await agGestor
        .post("/api/v1/pessoas")
        .set("X-CSRF-Token", csrf)
        .send({
          tipo_pessoa: "PF",
          nome: "Carlos Corretor",
          cpf_cnpj: "39053344705",
          email: "carlos@corretor.local",
          papel_principal: "corretor",
          papeis: ["corretor"],
          dados_corretor: { creci: "CRECI-RJ 12345" },
        });
      expect(resCorretor.status).toBe(201);
      expect(resCorretor.body.codigo).toBe("CR00001");
      const corretorId = resCorretor.body.id as number;

      const resAvalNaoPrestador = await agGestor
        .post(`/api/v1/pessoas/${corretorId}/avaliacoes`)
        .set("X-CSRF-Token", csrf)
        .send({ nota: 4 });
      expect(resAvalNaoPrestador.status).toBe(422);

      // 6. Busca global encontra por código PO00001 e mascara CPF
      const resBusca = await agGestor.get("/api/v1/busca?q=PO00001");
      expect(resBusca.status).toBe(200);
      expect(resBusca.body.dados).toHaveLength(1);
      expect(resBusca.body.dados[0].documentoMascarado).toBe("***.***.247-**");
      expect(JSON.stringify(resBusca.body)).not.toContain("52998224725");

      // 7. Garante pessoa com proprietário e inquilino simultâneos aceita quando imovel_referencia_id existe
      // Caso tabela imoveis ainda não exista (etapa 2.1), usa id sintético positivo; após 2.2 usa imóvel real
      let imovelRefId = 1;
      const existeImoveis = await sql<{ reg: string | null }>`
        SELECT to_regclass('public.imoveis')::text AS reg
      `.execute(db);
      const existeImovelProp = await sql<{ reg: string | null }>`
        SELECT to_regclass('public.imovel_proprietarios')::text AS reg
      `.execute(db);
      if (existeImoveis.rows[0]?.reg) {
        imovelRefId = await db.transaction().execute(async (tx) => {
          await sql`SET CONSTRAINTS ALL DEFERRED`.execute(tx);
          const imRes = await sql<{ id: number }>`
            INSERT INTO public.imoveis (
              codigo, tipo_imovel, logradouro, numero, cidade, estado, cep,
              pretensao, finalidade, locado, local_chaves
            )
            VALUES ('AP99999', 'apartamento', 'Rua Icaraí', '100', 'Niterói', 'RJ', '24220000',
                    'locacao', 'residencial', false, 'Na imobiliária')
            RETURNING id
          `.execute(tx);
          const idNovo = imRes.rows[0]?.id ?? 1;
          if (existeImovelProp.rows[0]?.reg) {
            await sql`
              INSERT INTO public.imovel_proprietarios (imovel_id, pessoa_id, cota_pb, ativo)
              VALUES (${idNovo}, ${pessoaId}, 10000, true)
            `.execute(tx);
          }
          return idNovo;
        });
      }

      const resAddInquilino = await agGestor
        .post(`/api/v1/pessoas/${pessoaId}/papeis`)
        .set("X-CSRF-Token", csrf)
        .send({
          papel: "inquilino",
          dados_inquilino: {
            imovel_referencia_id: imovelRefId,
            portal_origem_id: portal.id,
            renda_centavos: "800000",
          },
        });
      expect(resAddInquilino.status).toBe(200);
      expect(resAddInquilino.body.papeis).toEqual(
        expect.arrayContaining(["proprietario", "prestador", "inquilino"]),
      );

      // Linha do tempo retorna eventos da pessoa
      const resTimeline = await agGestor.get(`/api/v1/pessoas/${pessoaId}/linha-do-tempo`);
      expect(resTimeline.status).toBe(200);
      expect(resTimeline.body.dados.length).toBeGreaterThanOrEqual(2);
    } finally {
      await app.close();
    }
  });
});
