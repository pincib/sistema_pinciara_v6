import { type Kysely, sql } from "kysely";

const MODULOS_DESATIVADOS = [
  "conciliacao",
  "operacoes",
  "financeiro",
  "contratos",
  "ajuda",
] as const;

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const nome of MODULOS_DESATIVADOS) {
    await sql`
      INSERT INTO public.modulos_ativos (nome, ativo, ativado_em, desativado_em)
      VALUES (${nome}, false, NULL, now())
      ON CONFLICT (nome) DO UPDATE
      SET ativo = false,
          desativado_em = now()
    `.execute(db);
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const nome of MODULOS_DESATIVADOS) {
    await sql`
      UPDATE public.modulos_ativos
      SET ativo = true,
          ativado_em = now(),
          desativado_em = NULL
      WHERE nome = ${nome}
    `.execute(db);
  }
}
