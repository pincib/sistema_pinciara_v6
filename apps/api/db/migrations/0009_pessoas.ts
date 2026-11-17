import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.pessoas (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      codigo text NOT NULL UNIQUE,
      tipo_pessoa text NOT NULL CHECK (tipo_pessoa IN ('PF', 'PJ')),
      nome text NOT NULL CHECK (length(trim(nome)) >= 2),
      cpf_cnpj text,
      telefone text,
      email text,
      emails_extras jsonb NOT NULL DEFAULT '[]'::jsonb,
      nascimento date,
      rg text,
      profissao text,
      endereco jsonb,
      observacoes text,
      papel_principal text NOT NULL CHECK (
        papel_principal IN ('proprietario', 'inquilino', 'corretor', 'fornecedor', 'fiador', 'prestador')
      ),
      pendente boolean NOT NULL DEFAULT false,
      campos jsonb NOT NULL DEFAULT '{}'::jsonb,
      versao integer NOT NULL DEFAULT 1,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      deletado_em timestamptz,
      CONSTRAINT chk_pessoas_cpf_cnpj_tamanho CHECK (
        cpf_cnpj IS NULL
        OR (tipo_pessoa = 'PF' AND length(cpf_cnpj) = 11)
        OR (tipo_pessoa = 'PJ' AND length(cpf_cnpj) = 14)
      )
    )
  `.execute(db);

  await sql`
    CREATE UNIQUE INDEX uq_pessoas_cpf_cnpj
    ON public.pessoas (cpf_cnpj)
    WHERE cpf_cnpj IS NOT NULL
  `.execute(db);

  await sql`
    CREATE INDEX idx_pessoas_nome_trgm
    ON public.pessoas USING gin (nome gin_trgm_ops)
  `.execute(db);

  await sql`
    CREATE INDEX idx_pessoas_deletado_pendente
    ON public.pessoas (deletado_em, pendente)
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION public.fn_bloquear_alteracao_codigo_pessoa()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF NEW.codigo IS DISTINCT FROM OLD.codigo THEN
        RAISE EXCEPTION 'REGRA_NEGOCIO: Código da pessoa é imutável';
      END IF;
      RETURN NEW;
    END;
    $$
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_pessoas_codigo_imutavel
    BEFORE UPDATE ON public.pessoas
    FOR EACH ROW EXECUTE FUNCTION public.fn_bloquear_alteracao_codigo_pessoa()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_pessoas_versao
    BEFORE UPDATE ON public.pessoas
    FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
  `.execute(db);

  await sql`
    CREATE TABLE public.pessoa_papeis (
      pessoa_id integer NOT NULL REFERENCES public.pessoas(id) ON DELETE CASCADE,
      papel text NOT NULL CHECK (
        papel IN ('proprietario', 'inquilino', 'corretor', 'fornecedor', 'fiador', 'prestador')
      ),
      criado_em timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (pessoa_id, papel)
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.pessoa_proprietario (
      pessoa_id integer PRIMARY KEY REFERENCES public.pessoas(id) ON DELETE CASCADE,
      pix_chave text,
      banco text,
      agencia text,
      conta text,
      dia_repasse integer CHECK (dia_repasse IS NULL OR dia_repasse BETWEEN 1 AND 31)
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.pessoa_inquilino (
      pessoa_id integer PRIMARY KEY REFERENCES public.pessoas(id) ON DELETE CASCADE,
      imovel_referencia_id integer NOT NULL CHECK (imovel_referencia_id > 0),
      portal_origem_id integer NOT NULL REFERENCES public.listas_sistema(id),
      renda_centavos bigint CHECK (renda_centavos IS NULL OR renda_centavos >= 0),
      garantia_observacao text
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.pessoa_corretor (
      pessoa_id integer PRIMARY KEY REFERENCES public.pessoas(id) ON DELETE CASCADE,
      creci text
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.pessoa_fornecedor (
      pessoa_id integer PRIMARY KEY REFERENCES public.pessoas(id) ON DELETE CASCADE,
      ramo text
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.pessoa_fiador (
      pessoa_id integer PRIMARY KEY REFERENCES public.pessoas(id) ON DELETE CASCADE,
      renda_centavos bigint CHECK (renda_centavos IS NULL OR renda_centavos >= 0),
      patrimonio_centavos bigint CHECK (patrimonio_centavos IS NULL OR patrimonio_centavos >= 0)
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.pessoa_prestador (
      pessoa_id integer PRIMARY KEY REFERENCES public.pessoas(id) ON DELETE CASCADE,
      servico_prestado text,
      observacoes_internas text
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.prestador_avaliacoes (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      pessoa_id integer NOT NULL,
      papel text NOT NULL DEFAULT 'prestador' CHECK (papel = 'prestador'),
      nota integer NOT NULL CHECK (nota BETWEEN 1 AND 5),
      comentario text,
      autor_id integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT fk_prestador_avaliacoes_papel
        FOREIGN KEY (pessoa_id, papel)
        REFERENCES public.pessoa_papeis(pessoa_id, papel)
        ON DELETE CASCADE
    )
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.prestador_avaliacoes`.execute(db);
  await sql`DROP TABLE IF EXISTS public.pessoa_prestador`.execute(db);
  await sql`DROP TABLE IF EXISTS public.pessoa_fiador`.execute(db);
  await sql`DROP TABLE IF EXISTS public.pessoa_fornecedor`.execute(db);
  await sql`DROP TABLE IF EXISTS public.pessoa_corretor`.execute(db);
  await sql`DROP TABLE IF EXISTS public.pessoa_inquilino`.execute(db);
  await sql`DROP TABLE IF EXISTS public.pessoa_proprietario`.execute(db);
  await sql`DROP TABLE IF EXISTS public.pessoa_papeis`.execute(db);
  await sql`DROP TABLE IF EXISTS public.pessoas`.execute(db);
  await sql`DROP FUNCTION IF EXISTS public.fn_bloquear_alteracao_codigo_pessoa()`.execute(db);
}
