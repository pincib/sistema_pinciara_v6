import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.vistorias (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      codigo text NOT NULL UNIQUE CHECK (codigo ~ '^VT\\d+$'),
      imovel_id integer NOT NULL REFERENCES public.imoveis(id) ON DELETE RESTRICT,
      contrato_id integer REFERENCES public.contratos(id) ON DELETE RESTRICT,
      tipo text NOT NULL CHECK (tipo IN ('entrada', 'saida', 'cautelar', 'rotina')),
      data text NOT NULL CHECK (data ~ '^\\d{4}-\\d{2}-\\d{2}$'),
      laudo_emitido_em timestamptz,
      prazo_contestacao_ate text CHECK (
        prazo_contestacao_ate IS NULL OR prazo_contestacao_ate ~ '^\\d{4}-\\d{2}-\\d{2}$'
      ),
      estado text NOT NULL DEFAULT 'rascunho' CHECK (
        estado IN ('rascunho', 'emitida', 'contestada', 'encerrada')
      ),
      contestacao_texto text,
      contestada_em timestamptz,
      observacoes text,
      versao integer NOT NULL DEFAULT 1,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      deletado_em timestamptz,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      CHECK (tipo NOT IN ('entrada', 'saida') OR contrato_id IS NOT NULL)
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_vistorias_imovel ON public.vistorias (imovel_id) WHERE deletado_em IS NULL
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_vistorias_versao
    BEFORE UPDATE ON public.vistorias
    FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
  `.execute(db);

  await sql`
    CREATE TABLE public.vistoria_itens (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      vistoria_id integer NOT NULL REFERENCES public.vistorias(id) ON DELETE CASCADE,
      comodo text NOT NULL CHECK (length(trim(comodo)) >= 1),
      item text NOT NULL CHECK (length(trim(item)) >= 1),
      estado text NOT NULL CHECK (
        estado IN ('excelente', 'bom', 'regular', 'ruim', 'danificado', 'faltante')
      ),
      observacao text,
      anexo_ids integer[] NOT NULL DEFAULT '{}',
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE UNIQUE INDEX uq_vistoria_item_comodo_nome
    ON public.vistoria_itens (vistoria_id, lower(trim(comodo)), lower(trim(item)))
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP INDEX IF EXISTS public.uq_vistoria_item_comodo_nome`.execute(db);
  await sql`DROP TABLE IF EXISTS public.vistoria_itens`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trg_vistorias_versao ON public.vistorias`.execute(db);
  await sql`DROP TABLE IF EXISTS public.vistorias`.execute(db);
}
