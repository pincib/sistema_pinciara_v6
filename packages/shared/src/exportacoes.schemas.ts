import { z } from "zod";

export const LISTAGENS_EXPORTACAO = [
  "imoveis",
  "pessoas",
  "contratos",
  "leads",
  "manutencoes",
  "cobrancas",
  "repasses",
  "razao",
] as const;

export type ListagemExportacao = (typeof LISTAGENS_EXPORTACAO)[number];

export const FORMATOS_EXPORTACAO = ["xlsx", "pdf", "csv"] as const;
export type FormatoExportacao = (typeof FORMATOS_EXPORTACAO)[number];

export const ExportacaoParamSchema = z.object({
  listagem: z.enum(LISTAGENS_EXPORTACAO, { error: "Listagem de exportação inválida" }),
});

export const ExportacaoQuerySchema = z.object({
  formato: z.enum(FORMATOS_EXPORTACAO, {
    error: "Formato de exportação inválido (use xlsx, pdf ou csv)",
  }),
  q: z.string().trim().max(120).optional(),
  pendente: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

export type ExportacaoQueryInput = z.infer<typeof ExportacaoQuerySchema>;
