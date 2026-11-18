import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.trocas_titularidade (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      imovel_id integer NOT NULL REFERENCES public.imoveis(id) ON DELETE RESTRICT,
      contrato_id integer NOT NULL REFERENCES public.contratos(id) ON DELETE RESTRICT,
      concessionaria text NOT NULL CHECK (concessionaria IN ('luz', 'agua', 'gas', 'outra')),
      protocolo text,
      estado text NOT NULL DEFAULT 'pendente' CHECK (
        estado IN ('pendente', 'em_andamento', 'concluida', 'indeferida')
      ),
      justificativa text CHECK (
        estado <> 'indeferida' OR length(trim(coalesce(justificativa, ''))) >= 3
      ),
      observacoes text,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_trocas_imovel_contrato
    ON public.trocas_titularidade (imovel_id, contrato_id, estado)
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP INDEX IF EXISTS public.idx_trocas_imovel_contrato`.execute(db);
  await sql`DROP TABLE IF EXISTS public.trocas_titularidade`.execute(db);
}
