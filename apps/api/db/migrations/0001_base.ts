import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`CREATE EXTENSION IF NOT EXISTS pgcrypto`.execute(db);
  await sql`CREATE EXTENSION IF NOT EXISTS pg_trgm`.execute(db);

  await sql`
    CREATE TABLE public.sequencias (
      prefixo text PRIMARY KEY CHECK (length(trim(prefixo)) > 0),
      proximo integer NOT NULL DEFAULT 1 CHECK (proximo >= 1)
    )
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION public.fn_bloquear_mutacao_append_only()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      RAISE EXCEPTION 'REGRA_NEGOCIO: REGISTRO_IMUTAVEL_APPEND_ONLY'
        USING ERRCODE = 'P0001';
    END;
    $$
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION public.fn_atualiza_versao()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      NEW.versao := OLD.versao + 1;
      RETURN NEW;
    END;
    $$
  `.execute(db);

  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        CREATE ROLE anon NOLOGIN;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated NOLOGIN;
      END IF;
    END
    $$
  `.execute(db);

  await sql`REVOKE ALL ON SCHEMA public FROM PUBLIC, anon, authenticated`.execute(db);
  await sql`GRANT USAGE, CREATE ON SCHEMA public TO CURRENT_USER`.execute(db);
  await sql`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated`.execute(db);
  await sql`REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated`.execute(
    db,
  );
  await sql`REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated`.execute(
    db,
  );
  await sql`
    ALTER DEFAULT PRIVILEGES IN SCHEMA public
    REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated
  `.execute(db);
  await sql`
    ALTER DEFAULT PRIVILEGES IN SCHEMA public
    REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated
  `.execute(db);
  await sql`
    ALTER DEFAULT PRIVILEGES IN SCHEMA public
    REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.sequencias`.execute(db);
  await sql`DROP FUNCTION IF EXISTS public.fn_atualiza_versao()`.execute(db);
  await sql`DROP FUNCTION IF EXISTS public.fn_bloquear_mutacao_append_only()`.execute(db);
}
