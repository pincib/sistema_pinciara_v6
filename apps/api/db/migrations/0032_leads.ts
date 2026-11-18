import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE public.pessoa_corretor
    ADD COLUMN IF NOT EXISTS usuario_id integer UNIQUE REFERENCES public.usuarios(id) ON DELETE SET NULL
  `.execute(db);

  await sql`
    CREATE TABLE public.leads (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      codigo text NOT NULL UNIQUE CHECK (codigo ~ '^LE\\d+$'),
      tipo_registro text NOT NULL CHECK (tipo_registro IN ('lead', 'contato')),
      nome text NOT NULL CHECK (length(trim(nome)) > 0),
      telefone text,
      email text,
      portal_origem_id integer REFERENCES public.listas_sistema(id),
      corretor_id integer REFERENCES public.pessoas(id) ON DELETE RESTRICT,
      etapa text NOT NULL DEFAULT 'novo' CHECK (
        etapa IN ('novo', 'contato', 'visita', 'proposta', 'negociacao', 'ganho', 'perdido')
      ),
      motivo_perda text CHECK (
        motivo_perda IS NULL OR motivo_perda IN (
          'preco', 'localizacao', 'comprou_outro', 'desistiu', 'sem_contato', 'outro'
        )
      ),
      motivo_detalhe text,
      status_sla text NOT NULL DEFAULT 'pendente' CHECK (
        status_sla IN ('pendente', 'cumprido', 'estourado')
      ),
      data_limite_sla timestamptz,
      data_primeiro_contato timestamptz,
      orcamento_centavos bigint CHECK (orcamento_centavos IS NULL OR orcamento_centavos >= 0),
      preferencias text,
      campos jsonb NOT NULL DEFAULT '{}'::jsonb,
      versao integer NOT NULL DEFAULT 1,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      deletado_em timestamptz,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      CHECK (
        etapa <> 'perdido' OR (
          motivo_perda IS NOT NULL AND length(trim(coalesce(motivo_detalhe, ''))) >= 3
        )
      ),
      CHECK (tipo_registro <> 'contato' OR etapa = 'novo')
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_leads_tipo_etapa
    ON public.leads (tipo_registro, etapa)
    WHERE deletado_em IS NULL
  `.execute(db);

  await sql`
    CREATE INDEX idx_leads_corretor_sla
    ON public.leads (corretor_id, status_sla, data_limite_sla)
    WHERE deletado_em IS NULL
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_leads_versao
    BEFORE UPDATE ON public.leads
    FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
  `.execute(db);

  await sql`
    CREATE TABLE public.lead_imoveis (
      lead_id integer NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
      imovel_id integer NOT NULL REFERENCES public.imoveis(id) ON DELETE RESTRICT,
      prioridade integer NOT NULL CHECK (prioridade >= 1),
      interesse text NOT NULL DEFAULT 'medio' CHECK (interesse IN ('alto', 'medio', 'baixo')),
      criado_em timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (lead_id, imovel_id),
      UNIQUE (lead_id, prioridade)
    )
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION public.fn_validar_lead_completo()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    DECLARE
      v_lead_id integer;
      v_tipo text;
      v_portal integer;
      v_corretor integer;
      v_deletado timestamptz;
      v_qtd_imoveis integer;
    BEGIN
      IF TG_TABLE_NAME = 'leads' THEN
        IF TG_OP = 'DELETE' THEN
          RETURN NULL;
        END IF;
        v_lead_id := NEW.id;
      ELSE
        v_lead_id := COALESCE(NEW.lead_id, OLD.lead_id);
      END IF;

      SELECT tipo_registro, portal_origem_id, corretor_id, deletado_em
      INTO v_tipo, v_portal, v_corretor, v_deletado
      FROM public.leads
      WHERE id = v_lead_id;

      IF NOT FOUND OR v_deletado IS NOT NULL OR v_tipo <> 'lead' THEN
        RETURN NULL;
      END IF;

      PERFORM pg_advisory_xact_lock(hashtext('lead_imoveis:' || v_lead_id::text));

      SELECT count(*)::int INTO v_qtd_imoveis
      FROM public.lead_imoveis
      WHERE lead_id = v_lead_id;

      IF v_portal IS NULL OR v_corretor IS NULL OR v_qtd_imoveis < 1 THEN
        RAISE EXCEPTION 'REGRA_NEGOCIO: LEAD_INCOMPLETO (lead_id=%, portal=%, corretor=%, imoveis=%)',
          v_lead_id, v_portal, v_corretor, v_qtd_imoveis
          USING ERRCODE = 'P0001';
      END IF;

      RETURN NULL;
    END;
    $$
  `.execute(db);

  await sql`
    CREATE CONSTRAINT TRIGGER trg_leads_validar_completo
    AFTER INSERT OR UPDATE ON public.leads
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION public.fn_validar_lead_completo()
  `.execute(db);

  await sql`
    CREATE CONSTRAINT TRIGGER trg_lead_imoveis_validar_completo
    AFTER INSERT OR UPDATE OR DELETE ON public.lead_imoveis
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION public.fn_validar_lead_completo()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TRIGGER IF EXISTS trg_lead_imoveis_validar_completo ON public.lead_imoveis`.execute(
    db,
  );
  await sql`DROP TRIGGER IF EXISTS trg_leads_validar_completo ON public.leads`.execute(db);
  await sql`DROP FUNCTION IF EXISTS public.fn_validar_lead_completo()`.execute(db);
  await sql`DROP TABLE IF EXISTS public.lead_imoveis`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trg_leads_versao ON public.leads`.execute(db);
  await sql`DROP TABLE IF EXISTS public.leads`.execute(db);
  await sql`ALTER TABLE public.pessoa_corretor DROP COLUMN IF EXISTS usuario_id`.execute(db);
}
