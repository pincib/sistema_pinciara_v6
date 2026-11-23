import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE public.placa_minimos
      ADD COLUMN pretensao text NOT NULL DEFAULT 'ambos'
        CHECK (pretensao IN ('compre', 'alugue', 'ambos'))
  `.execute(db);

  await sql`
    ALTER TABLE public.placa_minimos
      DROP CONSTRAINT placa_minimos_pkey,
      ADD CONSTRAINT placa_minimos_pkey PRIMARY KEY (material, altura_cm, comprimento_cm, pretensao)
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE public.placa_minimos
      DROP CONSTRAINT placa_minimos_pkey,
      DROP COLUMN pretensao,
      ADD CONSTRAINT placa_minimos_pkey PRIMARY KEY (material, altura_cm, comprimento_cm)
  `.execute(db);
}
