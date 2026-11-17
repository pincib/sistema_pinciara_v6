import { type Kysely, sql } from "kysely";

const TEXTO_MODELO_PADRAO = [
  "CONTRATO DE LOCAÇÃO ({{contrato_codigo}})",
  "",
  "LOCADORES: {{proprietarios_nomes}}",
  "LOCATÁRIOS: {{inquilinos_nomes}}",
  "IMÓVEL: {{imovel_codigo}} — {{imovel_endereco}}",
  "FINALIDADE / LOCAÇÃO: {{tipo_locacao}}",
  "VIGÊNCIA: {{inicio}} até {{fim}} (Data-base: {{data_base}})",
  "VALOR DO ALUGUEL MENSAL: {{aluguel_formatado}} | VENCIMENTO TODO DIA {{dia_vencimento}}",
  "ÍNDICE DE REAJUSTE: {{indice_reajuste}}",
  "GARANTIA CONTRATUAL: {{garantia_resumo}}",
  "MULTA RESCISÓRIA INTEGRAL: {{multa_rescisao_meses}} aluguéis (proporcional conforme art. 4º da Lei 8.245/91)",
  "OBSERVAÇÕES: {{observacoes}}",
].join("\n");

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.modelos_contrato (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      chave text NOT NULL UNIQUE CHECK (length(trim(chave)) > 0),
      titulo text NOT NULL CHECK (length(trim(titulo)) > 0),
      texto_original text NOT NULL CHECK (length(trim(texto_original)) > 0),
      versao_atual integer NOT NULL DEFAULT 1 CHECK (versao_atual >= 1),
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.modelos_contrato_versoes (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      modelo_id integer NOT NULL REFERENCES public.modelos_contrato(id) ON DELETE CASCADE,
      versao integer NOT NULL CHECK (versao >= 1),
      titulo text NOT NULL CHECK (length(trim(titulo)) > 0),
      texto text NOT NULL CHECK (length(trim(texto)) > 0),
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      UNIQUE (modelo_id, versao)
    )
  `.execute(db);

  await sql`
    WITH inserido AS (
      INSERT INTO public.modelos_contrato (chave, titulo, texto_original, versao_atual)
      VALUES ('padrao', 'Contrato de Locação Padrão', ${TEXTO_MODELO_PADRAO}, 1)
      RETURNING id, titulo, texto_original
    )
    INSERT INTO public.modelos_contrato_versoes (modelo_id, versao, titulo, texto)
    SELECT id, 1, titulo, texto_original FROM inserido
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.modelos_contrato_versoes`.execute(db);
  await sql`DROP TABLE IF EXISTS public.modelos_contrato`.execute(db);
}
