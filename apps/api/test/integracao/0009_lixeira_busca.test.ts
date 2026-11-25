import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Test } from "@nestjs/testing";
import { sql } from "kysely";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrarAteUltima } from "../../db/migrador.js";
import { configurarAplicacaoNest } from "../../src/app.factory.js";
import { AppModule } from "../../src/app.module.js";
import { BuscaService } from "../../src/nucleo/busca/busca.service.js";
import { LixeiraService } from "../../src/nucleo/lixeira/lixeira.registry.js";
import { ModulosRegistryService } from "../../src/nucleo/modulos.registry.js";
import { criarPrimeiroGestor } from "../../src/nucleo/usuarios/criar-gestor.js";
import { criarBanco, fecharPool, obterUrlBancoTeste } from "../../src/shared-kernel/banco.js";
import { BANCO_KYSELY } from "../../src/shared-kernel/banco.module.js";
import { hashSenha } from "../../src/shared-kernel/senha.js";

function carregarEnvRaiz(): void {
  const caminhoEnv = resolve(process.cwd(), "../../.env");
  const caminhoEnvAtual = resolve(process.cwd(), ".env");
  const alvo = existsSync(caminhoEnv) ? caminhoEnv : caminhoEnvAtual;
  if (existsSync(alvo) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(alvo);
  }
}

carregarEnvRaiz();

describe("0009_lixeira_busca — lixeira, busca global, IDOR, dependências e módulos", () => {
  const { db, pool } = criarBanco(obterUrlBancoTeste());

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);

    await sql`
      CREATE TABLE public.itens_teste_lixeira (
        id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        codigo text NOT NULL,
        titulo text NOT NULL,
        cpf_cnpj text,
        responsavel_id integer,
        modulo text NOT NULL,
        tem_dependencia boolean NOT NULL DEFAULT false,
        deletado_em timestamptz
      )
    `.execute(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("remove logicamente, esconde da busca, restaura, bloqueia dependência, protege contra IDOR e mascara CPF", async () => {
    const gestor = await criarPrimeiroGestor(db, {
      nome: "Gestor Lixeira",
      email: "gestor@lixeira.local",
      senha: "SenhaGestor!2026",
    });

    const corretor1 = await db
      .insertInto("usuarios")
      .values({
        nome: "Corretor Um",
        email: "corretor1@lixeira.local",
        telefone: null,
        perfil: "administrativo",
        senha_hash: await hashSenha("SenhaCor1!2026"),
        ativo: true,
        trocar_senha: false,
        cor_tema: null,
        deletado_em: null,
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    const corretor2 = await db
      .insertInto("usuarios")
      .values({
        nome: "Corretor Dois",
        email: "corretor2@lixeira.local",
        telefone: null,
        perfil: "administrativo",
        senha_hash: await hashSenha("SenhaCor2!2026"),
        ativo: true,
        trocar_senha: false,
        cor_tema: null,
        deletado_em: null,
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    await db
      .insertInto("matriz_permissoes")
      .values([
        { perfil: "administrativo", modulo: "comercial", acao: "ler", permitido: true },
        { perfil: "administrativo", modulo: "nucleo", acao: "ler", permitido: true },
      ])
      .execute();

    await db
      .insertInto("modulos_ativos")
      .values([
        { nome: "cadastros", ativo: true, ativado_em: new Date(), desativado_em: null },
        { nome: "comercial", ativo: true, ativado_em: new Date(), desativado_em: null },
      ])
      .onConflict((oc) => oc.column("nome").doNothing())
      .execute();

    // Insere registros sintéticos reais no banco
    const imovelRes = await sql<{ id: number }>`
      INSERT INTO public.itens_teste_lixeira (codigo, titulo, cpf_cnpj, responsavel_id, modulo, tem_dependencia)
      VALUES ('AP00042', 'Apartamento Icaraí 3 quartos', '12345678901', ${gestor.id}, 'cadastros', true)
      RETURNING id
    `.execute(db);
    const imovelId = imovelRes.rows[0]?.id ?? 0;

    const leadCor1 = await sql<{ id: number }>`
      INSERT INTO public.itens_teste_lixeira (codigo, titulo, cpf_cnpj, responsavel_id, modulo, tem_dependencia)
      VALUES ('LE00010', 'Lead Próprio do Corretor Um', '98765432100', ${corretor1.id}, 'comercial', false)
      RETURNING id
    `.execute(db);
    const leadCor1Id = leadCor1.rows[0]?.id ?? 0;

    const leadCor2 = await sql<{ id: number }>`
      INSERT INTO public.itens_teste_lixeira (codigo, titulo, cpf_cnpj, responsavel_id, modulo, tem_dependencia)
      VALUES ('LE00011', 'Lead Exclusivo Outro Corretor', '11122233344', ${corretor2.id}, 'comercial', false)
      RETURNING id
    `.execute(db);
    const leadCor2Id = leadCor2.rows[0]?.id ?? 0;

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
      const modulosRegistry = modulo.get(ModulosRegistryService);
      modulosRegistry.registrarManifestos([
        { nome: "cadastros", dependeDe: ["nucleo"], permissoes: [], rotas: [] },
        { nome: "comercial", dependeDe: ["cadastros"], permissoes: [], rotas: [] },
      ]);
      const lixeiraService = modulo.get(LixeiraService);
      const buscaService = modulo.get(BuscaService);

      // Registra provedor de imóveis e leads com ownership restrito para testar IDOR
      buscaService.registrarProvedor({
        entidade: "imovel_teste",
        modulo: "cadastros",
        acao: "ler",
        buscar: async (termo) => {
          const padrao = `%${termo.toLowerCase()}%`;
          const rows = await sql<{
            id: number;
            codigo: string;
            titulo: string;
            cpf_cnpj: string | null;
          }>`
            SELECT id, codigo, titulo, cpf_cnpj
            FROM public.itens_teste_lixeira
            WHERE modulo = 'cadastros'
              AND deletado_em IS NULL
              AND (lower(codigo) LIKE ${padrao} OR lower(titulo) LIKE ${padrao})
          `.execute(db);
          return rows.rows.map((r) => ({
            entidade: "imovel_teste",
            id: String(r.id),
            codigo: r.codigo,
            titulo: r.titulo,
            subtitulo: `Proprietário CPF ${r.cpf_cnpj ?? ""}`,
            documentoMascarado: r.cpf_cnpj,
            rota: `/cadastros/imoveis/${r.id}`,
          }));
        },
      });

      buscaService.registrarProvedor({
        entidade: "lead_restrito_teste",
        modulo: "comercial",
        acao: "ler",
        buscar: async (termo, _limite, ctx) => {
          const padrao = `%${termo.toLowerCase()}%`;
          const rows = await sql<{
            id: number;
            codigo: string;
            titulo: string;
            cpf_cnpj: string | null;
            responsavel_id: number | null;
          }>`
            SELECT id, codigo, titulo, cpf_cnpj, responsavel_id
            FROM public.itens_teste_lixeira
            WHERE modulo = 'comercial'
              AND deletado_em IS NULL
              AND (lower(codigo) LIKE ${padrao} OR lower(titulo) LIKE ${padrao})
              AND (${ctx.perfil === "gestor"} OR responsavel_id = ${ctx.usuarioId})
          `.execute(db);
          return rows.rows.map((r) => ({
            entidade: "lead_restrito_teste",
            id: String(r.id),
            codigo: r.codigo,
            titulo: r.titulo,
            subtitulo: "Lead comercial",
            documentoMascarado: r.cpf_cnpj,
            rota: `/comercial/leads/${r.id}`,
          }));
        },
      });

      lixeiraService.registrarProvedor({
        entidade: "item_teste",
        modulo: "cadastros",
        listarDeletados: async (ctx) => {
          const rows = await sql<{
            id: number;
            codigo: string;
            titulo: string;
            deletado_em: Date;
            responsavel_id: number | null;
          }>`
            SELECT id, codigo, titulo, deletado_em, responsavel_id
            FROM public.itens_teste_lixeira
            WHERE deletado_em IS NOT NULL
              AND (${ctx.podeGerenciarModulo} OR responsavel_id = ${ctx.usuarioId})
            ORDER BY deletado_em DESC
          `.execute(db);
          return rows.rows.map((r) => ({
            entidade: "item_teste",
            id: String(r.id),
            codigo: r.codigo,
            titulo: r.titulo,
            modulo: "cadastros",
            deletado_em: r.deletado_em.toISOString(),
          }));
        },
        contarDeletados: async () => {
          const res = await sql<{ total: number }>`
            SELECT count(*)::int AS total FROM public.itens_teste_lixeira WHERE deletado_em IS NOT NULL
          `.execute(db);
          return res.rows[0]?.total ?? 0;
        },
        restaurar: async (id) => {
          const numId = Number.parseInt(id, 10);
          const res = await sql<{ id: number; codigo: string; titulo: string }>`
            UPDATE public.itens_teste_lixeira
            SET deletado_em = NULL
            WHERE id = ${numId} AND deletado_em IS NOT NULL
            RETURNING id, codigo, titulo
          `.execute(db);
          const r = res.rows[0];
          if (!r) {
            return null;
          }
          return {
            entidade: "item_teste",
            id: String(r.id),
            codigo: r.codigo,
            titulo: r.titulo,
            modulo: "cadastros",
            deletado_em: null,
          };
        },
        apagarDefinitivo: async (id) => {
          const numId = Number.parseInt(id, 10);
          const check = await sql<{ tem_dependencia: boolean }>`
            SELECT tem_dependencia FROM public.itens_teste_lixeira WHERE id = ${numId} AND deletado_em IS NOT NULL
          `.execute(db);
          if (!check.rows[0]) {
            return { encontrado: false };
          }
          if (check.rows[0].tem_dependencia) {
            return { encontrado: true, dependencias: ["Contrato CT00001 vinculado"] };
          }
          await sql`DELETE FROM public.itens_teste_lixeira WHERE id = ${numId}`.execute(db);
          return { encontrado: true };
        },
      });

      const srv = app.getHttpServer();
      const agGestor = request.agent(srv);
      const loginGestor = await agGestor
        .post("/api/v1/auth/login")
        .send({ email: "gestor@lixeira.local", senha: "SenhaGestor!2026" });
      const csrfGestor = loginGestor.body.csrf as string;

      const agCor1 = request.agent(srv);
      const loginCor1 = await agCor1
        .post("/api/v1/auth/login")
        .send({ email: "corretor1@lixeira.local", senha: "SenhaCor1!2026" });
      const csrfCor1 = loginCor1.body.csrf as string;

      // 1. Módulos HTTP endpoint
      const resModulos = await agCor1.get("/api/v1/modulos");
      expect(resModulos.status).toBe(200);
      expect(resModulos.body.dados.some((m: { nome: string }) => m.nome === "nucleo")).toBe(true);

      // 2. Busca por código AP00042 para gestor acha e mascara CPF
      const resBuscaCodigo = await agGestor.get("/api/v1/busca?q=AP00042");
      expect(resBuscaCodigo.status).toBe(200);
      expect(resBuscaCodigo.body.dados).toHaveLength(1);
      expect(resBuscaCodigo.body.dados[0].codigo).toBe("AP00042");
      expect(resBuscaCodigo.body.dados[0].documentoMascarado).toBe("***.***.789-**");
      expect(JSON.stringify(resBuscaCodigo.body)).not.toContain("12345678901");

      // 3. Corretor Um não encontra imóvel (sem cadastros.ler) nem lead alheio (IDOR)
      const resBuscaCor1Codigo = await agCor1.get("/api/v1/busca?q=AP00042");
      expect(resBuscaCor1Codigo.status).toBe(200);
      expect(resBuscaCor1Codigo.body.dados).toHaveLength(0);

      const resBuscaCor1Lead = await agCor1.get("/api/v1/busca?q=LE0001");
      expect(resBuscaCor1Lead.status).toBe(200);
      expect(resBuscaCor1Lead.body.dados.map((d: { codigo: string }) => d.codigo)).toEqual([
        "LE00010",
      ]);
      expect(JSON.stringify(resBuscaCor1Lead.body)).not.toContain("LE00011");

      // 4. Soft delete do imóvel e lead -> somem da busca e aparecem na lixeira
      await sql`
        UPDATE public.itens_teste_lixeira
        SET deletado_em = now()
        WHERE id IN (${imovelId}, ${leadCor1Id}, ${leadCor2Id})
      `.execute(db);

      const resBuscaAposLixo = await agGestor.get("/api/v1/busca?q=AP00042");
      expect(resBuscaAposLixo.body.dados).toHaveLength(0);

      // Corretor 1 vê na lixeira apenas o próprio item (dono), nunca o alheio
      const resLixoCor1 = await agCor1.get("/api/v1/lixeira");
      expect(resLixoCor1.status).toBe(200);
      expect(resLixoCor1.body.dados.map((d: { codigo: string }) => d.codigo)).toEqual(["LE00010"]);

      // Corretor 1 não pode restaurar sem cadastros.gerenciar
      const resCor1Restaura = await agCor1
        .post(`/api/v1/lixeira/item_teste/${imovelId}/restaurar`)
        .set("X-CSRF-Token", csrfCor1);
      expect(resCor1Restaura.status).toBe(403);

      // 5. Gestor tenta apagar definitivamente imóvel com dependência -> 409 DEPENDENCIA
      const resDelDep = await agGestor
        .delete(`/api/v1/lixeira/item_teste/${imovelId}`)
        .set("X-CSRF-Token", csrfGestor);
      expect(resDelDep.status).toBe(409);
      expect(resDelDep.body.erro.codigo).toBe("DEPENDENCIA");

      // 6. Gestor restaura imóvel -> volta à busca e sai da lixeira
      const resRestaura = await agGestor
        .post(`/api/v1/lixeira/item_teste/${imovelId}/restaurar`)
        .set("X-CSRF-Token", csrfGestor);
      expect(resRestaura.status).toBe(200);

      const resBuscaRestaurado = await agGestor.get("/api/v1/busca?q=AP00042");
      expect(resBuscaRestaurado.body.dados).toHaveLength(1);

      // 7. Esvaziar lixeira exige confirmação exata com contagem
      const resEsvaziarErrado = await agGestor
        .post("/api/v1/lixeira/esvaziar")
        .set("X-CSRF-Token", csrfGestor)
        .send({ confirmarContagem: 99 });
      expect(resEsvaziarErrado.status).toBe(422);

      const resEsvaziarCerto = await agGestor
        .post("/api/v1/lixeira/esvaziar")
        .set("X-CSRF-Token", csrfGestor)
        .send({ confirmarContagem: 2 });
      expect(resEsvaziarCerto.status).toBe(200);
      expect(resEsvaziarCerto.body.removidos).toBe(2);
    } finally {
      await app.close();
    }
  });
});
