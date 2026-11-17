import { z } from "zod";
import { ehDataIsoValida } from "./datas.js";

export const TIPOS_FERIADO = ["nacional", "estadual", "municipal"] as const;
export type TipoFeriado = (typeof TIPOS_FERIADO)[number];

export const FiltroFeriadosQuerySchema = z.object({
  ano: z.coerce.number().int().min(2000).max(2100).optional(),
});

export type FiltroFeriadosQueryInput = z.infer<typeof FiltroFeriadosQuerySchema>;

export const FeriadoItemSchema = z.object({
  data: z.string().refine(ehDataIsoValida, "Data de feriado inválida (use YYYY-MM-DD)"),
  descricao: z.string().trim().min(2, "Descrição obrigatória").max(160),
  tipo: z.enum(TIPOS_FERIADO, { error: "Tipo de feriado inválido" }),
});

export const AtualizarFeriadosSchema = z
  .object({
    ano: z.number().int().min(2000).max(2100).optional(),
    feriados: z.array(FeriadoItemSchema),
  })
  .superRefine((dados, ctx) => {
    if (dados.ano !== undefined) {
      const prefixo = `${dados.ano}-`;
      for (let i = 0; i < dados.feriados.length; i++) {
        const f = dados.feriados[i];
        if (f && !f.data.startsWith(prefixo)) {
          ctx.addIssue({
            code: "custom",
            path: ["feriados", i, "data"],
            message: `Feriado fora do ano informado (${dados.ano})`,
          });
        }
      }
    }
  });

export type AtualizarFeriadosInput = z.infer<typeof AtualizarFeriadosSchema>;
