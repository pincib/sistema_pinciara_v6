import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.garantias (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      contrato_id integer NOT NULL REFERENCES public.contratos(id) ON DELETE CASCADE,
      tipo text NOT NULL CHECK (
        tipo IN ('fiador', 'caucao', 'seguro_fianca', 'titulo_capitalizacao', 'sem_garantia')
      ),
      status text NOT NULL DEFAULT 'pendente' CHECK (
        status IN ('pendente', 'ativa', 'liberada', 'acionada')
      ),
      fiador_pessoa_id integer REFERENCES public.pessoas(id) ON DELETE RESTRICT,
      valor_centavos bigint,
      apolice_ou_titulo text,
      seguradora text,
      observacoes text,
      versao integer NOT NULL DEFAULT 1,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT chk_garantias_fiador CHECK (tipo <> 'fiador' OR fiador_pessoa_id IS NOT NULL),
      CONSTRAINT chk_garantias_valor CHECK (valor_centavos IS NULL OR valor_centavos >= 0),
      CONSTRAINT chk_garantias_sem_garantia CHECK (
        tipo <> 'sem_garantia' OR status IN ('pendente', 'liberada')
      )
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_garantias_contrato
    ON public.garantias (contrato_id)
  `.execute(db);

  await sql`
    CREATE INDEX idx_garantias_fiador
    ON public.garantias (fiador_pessoa_id)
    WHERE fiador_pessoa_id IS NOT NULL
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_garantias_versao
    BEFORE UPDATE ON public.garantias
    FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TRIGGER IF EXISTS trg_garantias_versao ON public.garantias`.execute(db);
  await sql`DROP TABLE IF EXISTS public.garantias`.execute(db);
}
