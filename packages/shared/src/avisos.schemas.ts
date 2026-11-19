import { z } from "zod";

export const TIPOS_AVISO = [
  "vencimento",
  "atribuicao",
  "lembrete",
  "ciclo_bimestral",
  "pendencia",
] as const;

export type TipoAviso = (typeof TIPOS_AVISO)[number];

export const FiltroAvisosSchema = z.object({
  lido: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
});

export type FiltroAvisosInput = z.infer<typeof FiltroAvisosSchema>;

export const AtualizarPreferenciasAvisosSchema = z.object({
  sino: z.boolean(),
});

export type AtualizarPreferenciasAvisosInput = z.infer<typeof AtualizarPreferenciasAvisosSchema>;
