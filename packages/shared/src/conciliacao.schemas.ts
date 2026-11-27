import { z } from "zod";

export const FORMATOS_ARQUIVO_BANCARIO = ["cnab240", "cnab400", "ofx"] as const;
export type FormatoArquivoBancario = (typeof FORMATOS_ARQUIVO_BANCARIO)[number];

export const EnviarArquivoBancarioSchema = z.object({
  nome_arquivo: z.string().trim().min(1, "Nome do arquivo obrigatório").max(200),
  formato: z.enum(FORMATOS_ARQUIVO_BANCARIO).optional(),
  conteudo: z
    .string()
    .min(10, "Conteúdo do arquivo bancário inválido")
    .max(5_000_000, "Arquivo bancário excede o limite de 5 MB"),
});

export type EnviarArquivoBancarioInput = z.infer<typeof EnviarArquivoBancarioSchema>;

export const STATUS_CONCILIACAO_ITEM = [
  "liquidado",
  "duplicado",
  "nao_localizado",
  "divergente",
  "ignorado",
  "resolvido",
] as const;
export type StatusConciliacaoItem = (typeof STATUS_CONCILIACAO_ITEM)[number];

export const FiltroConciliacaoItensSchema = z.object({
  arquivoId: z.coerce.number().int().positive().optional(),
  status: z.enum(STATUS_CONCILIACAO_ITEM).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
});

export type FiltroConciliacaoItensInput = z.infer<typeof FiltroConciliacaoItensSchema>;

export const ResolverConciliacaoItemSchema = z.object({
  justificativa: z
    .string()
    .trim()
    .min(5, "Justificativa deve ter pelo menos 5 caracteres")
    .max(500),
});

export type ResolverConciliacaoItemInput = z.infer<typeof ResolverConciliacaoItemSchema>;
