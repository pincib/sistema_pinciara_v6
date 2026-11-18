import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.agenda_eventos (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      usuario_id integer NOT NULL REFERENCES public.usuarios(id) ON DELETE RESTRICT,
      titulo text NOT NULL CHECK (length(trim(titulo)) >= 1),
      descricao text,
      inicio timestamptz NOT NULL,
      fim timestamptz NOT NULL,
      dia_inteiro boolean NOT NULL DEFAULT false,
      visibilidade text NOT NULL DEFAULT 'privado' CHECK (
        visibilidade IN ('privado', 'publico', 'perfis', 'pessoas')
      ),
      visivel_perfis text[] NOT NULL DEFAULT '{}',
      imovel_id integer REFERENCES public.imoveis(id) ON DELETE SET NULL,
      lead_id integer REFERENCES public.leads(id) ON DELETE SET NULL,
      regra_recorrencia text CHECK (
        regra_recorrencia IS NULL OR regra_recorrencia IN ('semanal', 'mensal', 'a_cada_n_meses')
      ),
      recorrencia_n integer CHECK (recorrencia_n IS NULL OR recorrencia_n >= 1),
      serie_id text,
      origem text NOT NULL DEFAULT 'manual' CHECK (
        origem IN ('manual', 'vencimento', 'visita', 'vistoria', 'followup', 'ciclo_bimestral')
      ),
      origem_ref text,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      CHECK (fim > inicio)
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_agenda_eventos_periodo ON public.agenda_eventos (inicio, fim)
  `.execute(db);

  await sql`
    CREATE INDEX idx_agenda_eventos_serie ON public.agenda_eventos (serie_id)
    WHERE serie_id IS NOT NULL
  `.execute(db);

  await sql`
    CREATE TABLE public.agenda_participantes (
      evento_id integer NOT NULL REFERENCES public.agenda_eventos(id) ON DELETE CASCADE,
      usuario_id integer NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
      PRIMARY KEY (evento_id, usuario_id)
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.agenda_tokens (
      usuario_id integer PRIMARY KEY REFERENCES public.usuarios(id) ON DELETE CASCADE,
      token_hash char(64) NOT NULL UNIQUE,
      criado_em timestamptz NOT NULL DEFAULT now(),
      revogado_em timestamptz
    )
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.agenda_tokens`.execute(db);
  await sql`DROP TABLE IF EXISTS public.agenda_participantes`.execute(db);
  await sql`DROP INDEX IF EXISTS public.idx_agenda_eventos_serie`.execute(db);
  await sql`DROP INDEX IF EXISTS public.idx_agenda_eventos_periodo`.execute(db);
  await sql`DROP TABLE IF EXISTS public.agenda_eventos`.execute(db);
}
