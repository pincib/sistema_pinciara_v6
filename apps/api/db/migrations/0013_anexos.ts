import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.anexos (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      entidade_tipo text NOT NULL CHECK (
        entidade_tipo IN (
          'imovel',
          'pessoa',
          'lead',
          'contrato',
          'despesa',
          'vistoria',
          'manutencao',
          'nota',
          'tabela_livre',
          'kanban_card',
          'iptu',
          'funesbom',
          'placa'
        )
      ),
      entidade_id integer NOT NULL CHECK (entidade_id > 0),
      categoria text NOT NULL CHECK (
        categoria IN (
          'foto',
          'comprovacao_renda',
          'identidade',
          'iptu',
          'funesbom',
          'documento',
          'comprovante',
          'laudo',
          'foto_vistoria'
        )
      ),
      nome_original text NOT NULL CHECK (length(trim(nome_original)) > 0),
      mime text NOT NULL CHECK (length(trim(mime)) > 0),
      tamanho_bytes integer NOT NULL CHECK (tamanho_bytes > 0 AND tamanho_bytes <= 10485760),
      sha256 char(64),
      drive_file_id text NOT NULL UNIQUE,
      status text NOT NULL DEFAULT 'pendente_confirmacao' CHECK (
        status IN ('pendente_confirmacao', 'disponivel', 'rejeitado')
      ),
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      deletado_em timestamptz
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_anexos_entidade
    ON public.anexos (entidade_tipo, entidade_id, deletado_em)
  `.execute(db);

  await sql`
    CREATE INDEX idx_anexos_status ON public.anexos (status)
  `.execute(db);

  await sql`
    ALTER TABLE public.placas
    ADD CONSTRAINT fk_placas_foto_anexo
    FOREIGN KEY (foto_anexo_id) REFERENCES public.anexos(id) ON DELETE SET NULL
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE public.placas DROP CONSTRAINT IF EXISTS fk_placas_foto_anexo`.execute(db);
  await sql`DROP TABLE IF EXISTS public.anexos`.execute(db);
}
