import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.usuarios (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      nome text NOT NULL CHECK (length(trim(nome)) > 0),
      email text NOT NULL CHECK (length(trim(email)) > 0),
      telefone text,
      perfil text NOT NULL CHECK (perfil IN ('gestor', 'financeiro', 'administrativo', 'comercial')),
      senha_hash text NOT NULL CHECK (length(trim(senha_hash)) > 0),
      ativo boolean NOT NULL DEFAULT true,
      trocar_senha boolean NOT NULL DEFAULT false,
      cor_tema text,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      deletado_em timestamptz
    )
  `.execute(db);

  await sql`
    CREATE UNIQUE INDEX uq_usuarios_email_lower
    ON public.usuarios (lower(email))
  `.execute(db);

  await sql`
    CREATE INDEX idx_usuarios_perfil_ativo
    ON public.usuarios (perfil, ativo)
    WHERE deletado_em IS NULL
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.usuarios`.execute(db);
}
