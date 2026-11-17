import { z } from "zod";

export const FiltroLixeiraSchema = z.object({
  entidade: z.string().trim().min(1).max(60).optional(),
});

export type FiltroLixeiraInput = z.infer<typeof FiltroLixeiraSchema>;

export const EsvaziarLixeiraSchema = z.object({
  confirmarContagem: z.number().int().min(0, "Contagem de confirmação inválida"),
});

export type EsvaziarLixeiraInput = z.infer<typeof EsvaziarLixeiraSchema>;

export const BuscaGlobalQuerySchema = z.object({
  q: z.string().trim().min(1, "Informe o termo de busca").max(120),
  limite: z.coerce.number().int().min(1).max(50).default(20),
});

export type BuscaGlobalQueryInput = z.infer<typeof BuscaGlobalQuerySchema>;

export interface ItemLixeiraDto {
  entidade: string;
  id: string;
  codigo: string | null;
  titulo: string;
  modulo: string;
  deletado_em: string | null;
}

export const ConcluirCadastroSchema = z
  .object({
    versao: z.number().int().positive("Versão inválida").optional(),
  })
  .default({});

export type ConcluirCadastroInput = z.infer<typeof ConcluirCadastroSchema>;

export interface ItemBuscaGlobalDto {
  entidade: string;
  id: string;
  codigo: string | null;
  titulo: string;
  subtitulo: string | null;
  documentoMascarado: string | null;
  rota: string;
  pendente?: boolean;
}
