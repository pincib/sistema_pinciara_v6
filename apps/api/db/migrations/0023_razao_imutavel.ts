import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TRIGGER trg_razao_nao_muda_row
    BEFORE UPDATE OR DELETE ON public.razao
    FOR EACH ROW EXECUTE FUNCTION public.fn_bloquear_mutacao_append_only()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_razao_nao_muda_truncate
    BEFORE TRUNCATE ON public.razao
    FOR EACH STATEMENT EXECUTE FUNCTION public.fn_bloquear_mutacao_append_only()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TRIGGER IF EXISTS trg_razao_nao_muda_truncate ON public.razao`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trg_razao_nao_muda_row ON public.razao`.execute(db);
}
