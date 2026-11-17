import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.matriz_permissoes (
      perfil text NOT NULL CHECK (perfil IN ('gestor', 'financeiro', 'administrativo', 'comercial')),
      modulo text NOT NULL CHECK (length(trim(modulo)) > 0),
      acao text NOT NULL CHECK (acao IN ('ler', 'escrever', 'gerenciar')),
      permitido boolean NOT NULL DEFAULT false,
      PRIMARY KEY (perfil, modulo, acao)
    )
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.matriz_permissoes`.execute(db);
}
