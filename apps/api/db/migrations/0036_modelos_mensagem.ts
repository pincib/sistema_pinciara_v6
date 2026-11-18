import { type Kysely, sql } from "kysely";

const TEXTO_FOLLOWUP_LEAD_ORIGINAL = [
  "Olá, {{nome}}!",
  "Tudo bem? Recebemos seu interesse em {{imovel}} pela Pinciara Imóveis.",
  "Podemos conversar ou agendar uma visita?",
].join("\n");

const TEXTO_ATUALIZACAO_BIMESTRAL_ORIGINAL = [
  "Olá, {{nome}}!",
  "Tudo bem? Estamos realizando nossa atualização bimestral de imóveis na Pinciara Imóveis.",
  "Seu imóvel segue disponível nas mesmas condições?",
].join("\n");

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.modelos_mensagem (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      chave text NOT NULL UNIQUE CHECK (chave IN ('followup_lead', 'atualizacao_bimestral')),
      titulo text NOT NULL CHECK (length(trim(titulo)) > 0),
      texto_original text NOT NULL CHECK (length(trim(texto_original)) > 0),
      texto text NOT NULL CHECK (length(trim(texto)) > 0),
      versao integer NOT NULL DEFAULT 1 CHECK (versao >= 1),
      autor_id integer,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.modelos_mensagem_versoes (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      modelo_id integer NOT NULL REFERENCES public.modelos_mensagem(id) ON DELETE RESTRICT,
      chave text NOT NULL CHECK (chave IN ('followup_lead', 'atualizacao_bimestral')),
      versao integer NOT NULL CHECK (versao >= 1),
      texto text NOT NULL CHECK (length(trim(texto)) > 0),
      autor_id integer,
      criado_em timestamptz NOT NULL DEFAULT now(),
      UNIQUE (modelo_id, versao)
    )
  `.execute(db);

  await sql`
    WITH inseridos AS (
      INSERT INTO public.modelos_mensagem (chave, titulo, texto_original, texto, versao)
      VALUES
        ('followup_lead', 'Follow-up de Lead (WhatsApp)', ${TEXTO_FOLLOWUP_LEAD_ORIGINAL}, ${TEXTO_FOLLOWUP_LEAD_ORIGINAL}, 1),
        ('atualizacao_bimestral', 'Atualização Bimestral de Proprietário (WhatsApp)', ${TEXTO_ATUALIZACAO_BIMESTRAL_ORIGINAL}, ${TEXTO_ATUALIZACAO_BIMESTRAL_ORIGINAL}, 1)
      RETURNING id, chave, versao, texto
    )
    INSERT INTO public.modelos_mensagem_versoes (modelo_id, chave, versao, texto)
    SELECT id, chave, versao, texto FROM inseridos
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.modelos_mensagem_versoes`.execute(db);
  await sql`DROP TABLE IF EXISTS public.modelos_mensagem`.execute(db);
}
