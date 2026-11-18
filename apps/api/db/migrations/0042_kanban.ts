import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.kanban_quadros (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      nome text NOT NULL CHECK (length(trim(nome)) >= 1),
      tipo text NOT NULL DEFAULT 'tarefas' CHECK (tipo IN ('tarefas', 'funil_interno', 'geral')),
      imovel_id integer REFERENCES public.imoveis(id) ON DELETE SET NULL,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.kanban_colunas (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      quadro_id integer NOT NULL REFERENCES public.kanban_quadros(id) ON DELETE CASCADE,
      nome text NOT NULL CHECK (length(trim(nome)) >= 1),
      posicao bigint NOT NULL,
      regra text CHECK (regra IS NULL OR regra IN ('motivo_obrigatorio')),
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_kanban_colunas_quadro ON public.kanban_colunas (quadro_id, posicao, id)
  `.execute(db);

  await sql`
    CREATE TABLE public.kanban_cards (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      quadro_id integer NOT NULL REFERENCES public.kanban_quadros(id) ON DELETE CASCADE,
      coluna_id integer NOT NULL REFERENCES public.kanban_colunas(id) ON DELETE CASCADE,
      titulo text NOT NULL CHECK (length(trim(titulo)) >= 1),
      descricao text,
      responsavel_id integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      prazo text CHECK (prazo IS NULL OR prazo ~ '^\\d{4}-\\d{2}-\\d{2}$'),
      prioridade text NOT NULL DEFAULT 'media' CHECK (
        prioridade IN ('baixa', 'media', 'alta', 'urgente')
      ),
      imovel_id integer REFERENCES public.imoveis(id) ON DELETE SET NULL,
      lead_id integer REFERENCES public.leads(id) ON DELETE SET NULL,
      motivo_perda text CHECK (motivo_perda IS NULL OR length(trim(motivo_perda)) >= 3),
      posicao bigint NOT NULL,
      versao integer NOT NULL DEFAULT 1,
      campos jsonb NOT NULL DEFAULT '{}'::jsonb,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_kanban_cards_coluna_pos ON public.kanban_cards (coluna_id, posicao, id)
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_kanban_cards_versao
    BEFORE UPDATE ON public.kanban_cards
    FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
  `.execute(db);

  await sql`
    CREATE TABLE public.kanban_checklist (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      card_id integer NOT NULL REFERENCES public.kanban_cards(id) ON DELETE CASCADE,
      texto text NOT NULL CHECK (length(trim(texto)) >= 1),
      feito boolean NOT NULL DEFAULT false,
      posicao bigint NOT NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.kanban_rotulos (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      quadro_id integer NOT NULL REFERENCES public.kanban_quadros(id) ON DELETE CASCADE,
      nome text NOT NULL CHECK (length(trim(nome)) >= 1),
      cor text NOT NULL DEFAULT '#64748B'
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.kanban_card_rotulos (
      card_id integer NOT NULL REFERENCES public.kanban_cards(id) ON DELETE CASCADE,
      rotulo_id integer NOT NULL REFERENCES public.kanban_rotulos(id) ON DELETE CASCADE,
      PRIMARY KEY (card_id, rotulo_id)
    )
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.kanban_card_rotulos`.execute(db);
  await sql`DROP TABLE IF EXISTS public.kanban_rotulos`.execute(db);
  await sql`DROP TABLE IF EXISTS public.kanban_checklist`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trg_kanban_cards_versao ON public.kanban_cards`.execute(db);
  await sql`DROP INDEX IF EXISTS public.idx_kanban_cards_coluna_pos`.execute(db);
  await sql`DROP TABLE IF EXISTS public.kanban_cards`.execute(db);
  await sql`DROP INDEX IF EXISTS public.idx_kanban_colunas_quadro`.execute(db);
  await sql`DROP TABLE IF EXISTS public.kanban_colunas`.execute(db);
  await sql`DROP TABLE IF EXISTS public.kanban_quadros`.execute(db);
}
