import { z } from "zod";
import { ehCompetenciaValida, ehDataIsoValida } from "./datas.js";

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

export const STATUS_COBRANCA = ["aberta", "atrasada", "paga", "cancelada"] as const;
export type StatusCobranca = (typeof STATUS_COBRANCA)[number];

export const TIPOS_ITEM_COBRANCA = [
  "aluguel",
  "iptu",
  "condominio",
  "seguro",
  "reembolso_manutencao",
  "recobranca_despesa",
  "credito_abatimento",
  "outro",
] as const;
export type TipoItemCobranca = (typeof TIPOS_ITEM_COBRANCA)[number];

export const CompetenciaParamSchema = z
  .string()
  .refine(ehCompetenciaValida, "Competência deve estar no formato AAAA-MM");

export const FiltroCobrancasSchema = z.object({
  competencia: z.string().refine(ehCompetenciaValida, "Competência inválida").optional(),
  status: z.enum(STATUS_COBRANCA).optional(),
  contratoId: z.coerce.number().int().positive().optional(),
  imovelId: z.coerce.number().int().positive().optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
});

export type FiltroCobrancasInput = z.infer<typeof FiltroCobrancasSchema>;

export const AdicionarRubricaSchema = z
  .object({
    tipo: z.enum(TIPOS_ITEM_COBRANCA, { error: "Tipo de rubrica inválido" }),
    descricao: z.string().trim().min(2, "Descrição obrigatória").max(240),
    valor_centavos: z
      .string({ error: "Valor em centavos obrigatório" })
      .trim()
      .regex(/^-?\d+$/, "Valor monetário deve ser string decimal de centavos")
      .refine((v) => BigInt(v) !== 0n, "Valor da rubrica não pode ser zero"),
    repassavel: z.boolean().default(false),
  })
  .superRefine((dados, ctx) => {
    const val = BigInt(dados.valor_centavos);
    if (dados.tipo === "credito_abatimento" && val >= 0n) {
      ctx.addIssue({
        code: "custom",
        path: ["valor_centavos"],
        message: "Crédito de abatimento deve ter valor negativo em centavos",
      });
    } else if (dados.tipo !== "credito_abatimento" && val <= 0n) {
      ctx.addIssue({
        code: "custom",
        path: ["valor_centavos"],
        message: "Valor da rubrica deve ser maior que zero",
      });
    }
  });

export type AdicionarRubricaInput = z.infer<typeof AdicionarRubricaSchema>;

export const SimulacaoEncargosQuerySchema = z.object({
  cobrancaId: z.coerce.number().int().positive("Cobrança inválida"),
  dataPagamento: z.string().refine(ehDataIsoValida, "Data de pagamento inválida (use YYYY-MM-DD)"),
});

export type SimulacaoEncargosQueryInput = z.infer<typeof SimulacaoEncargosQuerySchema>;
