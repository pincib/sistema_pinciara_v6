import { z } from "zod";

export const FORMATOS_ARQUIVO_BANCARIO = ["cnab240", "cnab400", "ofx"] as const;
export type FormatoArquivoBancario = (typeof FORMATOS_ARQUIVO_BANCARIO)[number];

export const EnviarArquivoBancarioSchema = z.object({
  nome_arquivo: z.string().trim().min(1, "Nome do arquivo obrigatório").max(200),
  formato: z.enum(FORMATOS_ARQUIVO_BANCARIO).optional(),
  conteudo: z.string().min(10, "Conteúdo do arquivo bancário inválido"),
});

export type EnviarArquivoBancarioInput = z.infer<typeof EnviarArquivoBancarioSchema>;
