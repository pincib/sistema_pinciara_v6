import { type Kysely, sql } from "kysely";

// Pessoas com código PES* (carga antiga) viram proprietários com código PO*,
// numerados a partir do maior PO existente, sem colisão.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    INSERT INTO public.pessoa_papeis (pessoa_id, papel)
    SELECT id, 'proprietario' FROM public.pessoas WHERE codigo LIKE 'PES%'
    ON CONFLICT DO NOTHING
  `.execute(db);

  await sql`
    INSERT INTO public.pessoa_proprietario (pessoa_id)
    SELECT id FROM public.pessoas WHERE codigo LIKE 'PES%'
    ON CONFLICT DO NOTHING
  `.execute(db);

  // o trigger proíbe mudar código; só esta migração o contorna
  await sql`ALTER TABLE public.pessoas DISABLE TRIGGER trg_pessoas_codigo_imutavel`.execute(db);

  await sql`
    WITH base AS (
      SELECT COALESCE(MAX(substring(codigo FROM 3)::int), 0) AS maior
      FROM public.pessoas WHERE codigo ~ '^PO[0-9]+$'
    ),
    novos AS (
      SELECT p.id, 'PO' || lpad((b.maior + row_number() OVER (ORDER BY p.id))::text, 4, '0') AS codigo
      FROM public.pessoas p CROSS JOIN base b
      WHERE p.codigo LIKE 'PES%'
    )
    UPDATE public.pessoas p
    SET codigo = n.codigo, papel_principal = 'proprietario'
    FROM novos n WHERE p.id = n.id
  `.execute(db);

  await sql`ALTER TABLE public.pessoas ENABLE TRIGGER trg_pessoas_codigo_imutavel`.execute(db);

  await sql`
    INSERT INTO public.sequencias (prefixo, proximo)
    SELECT 'PO', COALESCE(MAX(substring(codigo FROM 3)::int), 0) + 1
    FROM public.pessoas WHERE codigo ~ '^PO[0-9]+$'
    ON CONFLICT (prefixo) DO UPDATE SET proximo = GREATEST(public.sequencias.proximo, EXCLUDED.proximo)
  `.execute(db);
}

export async function down(_db: Kysely<unknown>): Promise<void> {
  // não reverte: os códigos PES antigos não são guardados
}
