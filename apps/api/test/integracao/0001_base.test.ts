import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { mapearErroTriggerPostgres } from "@pinciara/shared";
import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrarAteUltima, reverterUltimaMigracao } from "../../db/migrador.js";
import { criarBanco, fecharPool, obterUrlBancoTeste } from "../../src/shared-kernel/banco.js";

function carregarEnvRaiz(): void {
  const caminhoEnv = resolve(process.cwd(), "../../.env");
  const caminhoEnvAtual = resolve(process.cwd(), ".env");
  const alvo = existsSync(caminhoEnv) ? caminhoEnv : caminhoEnvAtual;
  if (existsSync(alvo) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(alvo);
  }
}

carregarEnvRaiz();

describe("0001_base — banco, migrações, append-only e privilégios", () => {
  const urlTeste = obterUrlBancoTeste();
  const { db, pool } = criarBanco(urlTeste);

  beforeAll(async () => {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
  });

  afterAll(async () => {
    await fecharPool(db, pool);
  });

  it("retorna int8 (bigint) como bigint nativo e nunca como number", async () => {
    const res = await sql<{ grande: bigint }>`SELECT 9007199254740993::bigint AS grande`.execute(
      db,
    );
    const valor = res.rows[0]?.grande;
    expect(typeof valor).toBe("bigint");
    expect(valor).toBe(9007199254740993n);
  });

  it("instala extensões pgcrypto e pg_trgm e cria tabela sequencias", async () => {
    const ext = await sql<{ extname: string }>`
      SELECT extname FROM pg_extension WHERE extname IN ('pgcrypto', 'pg_trgm') ORDER BY extname
    `.execute(db);
    expect(ext.rows.map((r) => r.extname)).toEqual(["pg_trgm", "pgcrypto"]);

    await db
      .insertInto("sequencias")
      .values({ prefixo: "TST", proximo: 1 })
      .onConflict((oc) => oc.column("prefixo").doNothing())
      .execute();

    const seq = await db
      .selectFrom("sequencias")
      .selectAll()
      .where("prefixo", "=", "TST")
      .executeTakeFirst();
    expect(seq?.proximo).toBe(1);
  });

  it("bloqueia UPDATE, DELETE e TRUNCATE em tabela com trigger append-only", async () => {
    await sql`DROP TABLE IF EXISTS public._teste_append_only`.execute(db);
    await sql`
      CREATE TABLE public._teste_append_only (
        id integer generated always as identity primary key,
        texto text not null
      )
    `.execute(db);
    await sql`
      CREATE TRIGGER trg_teste_append_only_row
      BEFORE UPDATE OR DELETE ON public._teste_append_only
      FOR EACH ROW EXECUTE FUNCTION public.fn_bloquear_mutacao_append_only()
    `.execute(db);
    await sql`
      CREATE TRIGGER trg_teste_append_only_truncate
      BEFORE TRUNCATE ON public._teste_append_only
      FOR EACH STATEMENT EXECUTE FUNCTION public.fn_bloquear_mutacao_append_only()
    `.execute(db);

    await sql`INSERT INTO public._teste_append_only (texto) VALUES ('linha1')`.execute(db);

    await expect(
      sql`UPDATE public._teste_append_only SET texto = 'alterado'`.execute(db),
    ).rejects.toThrow(/REGRA_NEGOCIO/);

    await expect(sql`DELETE FROM public._teste_append_only`.execute(db)).rejects.toThrow(
      /REGRA_NEGOCIO/,
    );

    await expect(sql`TRUNCATE TABLE public._teste_append_only`.execute(db)).rejects.toThrow(
      /REGRA_NEGOCIO/,
    );

    try {
      await sql`UPDATE public._teste_append_only SET texto = 'x'`.execute(db);
    } catch (err) {
      const mensagem = err instanceof Error ? err.message : String(err);
      const mapeado = mapearErroTriggerPostgres(mensagem);
      expect(mapeado?.status).toBe(422);
      expect(mapeado?.codigo).toBe("REGRA_NEGOCIO");
    }

    await sql`DROP TABLE public._teste_append_only`.execute(db);
  });

  it("incrementa coluna versao com fn_atualiza_versao", async () => {
    await sql`DROP TABLE IF EXISTS public._teste_versao`.execute(db);
    await sql`
      CREATE TABLE public._teste_versao (
        id integer generated always as identity primary key,
        nome text not null,
        versao integer not null default 1
      )
    `.execute(db);
    await sql`
      CREATE TRIGGER trg_teste_versao
      BEFORE UPDATE ON public._teste_versao
      FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
    `.execute(db);

    await sql`INSERT INTO public._teste_versao (nome) VALUES ('a')`.execute(db);
    const atualizado = await sql<{ versao: number }>`
      UPDATE public._teste_versao SET nome = 'b' RETURNING versao
    `.execute(db);
    expect(atualizado.rows[0]?.versao).toBe(2);

    await sql`DROP TABLE public._teste_versao`.execute(db);
  });

  it("revoga privilégios de anon e authenticated no schema public e tabelas", async () => {
    const privSchema = await sql<{ anon_uso: boolean; auth_uso: boolean }>`
      SELECT
        has_schema_privilege('anon', 'public', 'USAGE') AS anon_uso,
        has_schema_privilege('authenticated', 'public', 'USAGE') AS auth_uso
    `.execute(db);
    expect(privSchema.rows[0]).toEqual({ anon_uso: false, auth_uso: false });

    const privTabela = await sql<{ anon_sel: boolean; auth_sel: boolean }>`
      SELECT
        has_table_privilege('anon', 'public.sequencias', 'SELECT') AS anon_sel,
        has_table_privilege('authenticated', 'public.sequencias', 'SELECT') AS auth_sel
    `.execute(db);
    expect(privTabela.rows[0]).toEqual({ anon_sel: false, auth_sel: false });

    await expect(
      db.transaction().execute(async (trx) => {
        await sql`SET LOCAL ROLE anon`.execute(trx);
        await sql`SELECT * FROM public.sequencias`.execute(trx);
      }),
    ).rejects.toThrow();
  });

  it("permite desfazer a última migração em ambiente não produtivo e reaplicar", async () => {
    await reverterUltimaMigracao(db, "test");
    await migrarAteUltima(db);
  });
});
