import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.grade_marcas (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      contrato_id integer NOT NULL REFERENCES public.contratos(id) ON DELETE RESTRICT,
      competencia char(7) NOT NULL CHECK (competencia ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
      marca text NOT NULL CHECK (marca IN ('PROP', 'NT', 'DAP')),
      observacao text,
      marcado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      UNIQUE (contrato_id, competencia)
    )
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_grade_marcas_mes_fechado
    BEFORE INSERT OR UPDATE OR DELETE ON public.grade_marcas
    FOR EACH ROW EXECUTE FUNCTION public.fn_trg_competencia_direta_mes_fechado()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TRIGGER IF EXISTS trg_grade_marcas_mes_fechado ON public.grade_marcas`.execute(db);
  await sql`DROP TABLE IF EXISTS public.grade_marcas`.execute(db);
}
