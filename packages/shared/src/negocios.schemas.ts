import { z } from "zod";

export const COLUNAS_ATUALIZACAO_BIMESTRAL = [
  "atualizar",
  "contatado",
  "atualizado",
  "retirado",
  "invalido",
] as const;

export type ColunaAtualizacaoBimestral = (typeof COLUNAS_ATUALIZACAO_BIMESTRAL)[number];

export const AbrirCicloBimestralSchema = z.object({
  duracao_dias: z.coerce.number().int().min(1).max(365).optional(),
});

export type AbrirCicloBimestralInput = z.infer<typeof AbrirCicloBimestralSchema>;

export const AtualizarCicloBimestralSchema = z.object({
  duracao_dias: z.coerce.number().int().min(1).max(365),
});

export type AtualizarCicloBimestralInput = z.infer<typeof AtualizarCicloBimestralSchema>;

export const MoverCartaoBimestralSchema = z.object({
  coluna: z.enum(COLUNAS_ATUALIZACAO_BIMESTRAL),
  versao: z.coerce.number().int().positive(),
  confirmado: z.boolean().optional(),
});

export type MoverCartaoBimestralInput = z.infer<typeof MoverCartaoBimestralSchema>;

export const CORES_ETIQUETA_NEGOCIO = [
  "verde",
  "amarelo",
  "laranja",
  "vermelho",
  "roxo",
  "azul",
] as const;

export type CorEtiquetaNegocio = (typeof CORES_ETIQUETA_NEGOCIO)[number];

// cor null remove a etiqueta.
export const DefinirEtiquetaProprietarioSchema = z.object({
  cor: z.enum(CORES_ETIQUETA_NEGOCIO).nullable(),
  texto: z.string().trim().max(20).default(""),
});

export type DefinirEtiquetaProprietarioInput = z.infer<typeof DefinirEtiquetaProprietarioSchema>;

export const ReativarImovelProprietarioSchema = z.object({
  imovel_id: z.coerce.number().int().positive(),
});

export type ReativarImovelProprietarioInput = z.infer<typeof ReativarImovelProprietarioSchema>;
