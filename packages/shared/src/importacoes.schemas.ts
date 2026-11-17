import { z } from "zod";

export const ENTIDADES_IMPORTACAO = ["pessoa", "imovel", "lead"] as const;
export type EntidadeImportacao = (typeof ENTIDADES_IMPORTACAO)[number];

export const STATUS_LOTE_IMPORTACAO = [
  "mapear",
  "validado_com_erros",
  "validado",
  "gravado",
  "desfeito",
] as const;
export type StatusLoteImportacao = (typeof STATUS_LOTE_IMPORTACAO)[number];

export const TAMANHO_MAXIMO_CSV_BYTES = 4 * 1024 * 1024;

export const CriarLoteImportacaoSchema = z.object({
  entidade: z.enum(ENTIDADES_IMPORTACAO, { error: "Entidade de importação inválida" }),
  nome_arquivo: z.string().trim().min(1, "Nome do arquivo obrigatório").max(255),
  conteudo_csv: z
    .string({ error: "Conteúdo CSV obrigatório" })
    .min(1, "Arquivo CSV vazio")
    .refine(
      (txt) => new TextEncoder().encode(txt).length <= TAMANHO_MAXIMO_CSV_BYTES,
      "Arquivo CSV excede o limite de 4 MB",
    ),
  separador: z.enum([";", ","]).optional(),
});

export type CriarLoteImportacaoInput = z.infer<typeof CriarLoteImportacaoSchema>;

export const MapeamentoImportacaoSchema = z.object({
  mapeamento: z
    .record(z.string().trim().min(1), z.string().trim().min(1))
    .refine((m) => Object.keys(m).length > 0, "Informe ao menos uma coluna mapeada"),
});

export type MapeamentoImportacaoInput = z.infer<typeof MapeamentoImportacaoSchema>;
