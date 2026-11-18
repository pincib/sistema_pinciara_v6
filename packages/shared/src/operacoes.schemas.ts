import { z } from "zod";
import { ehDataIsoValida } from "./datas.js";
import { DinheiroStringSchema } from "./pessoas.schemas.js";

export const PRIORIDADES_MANUTENCAO = ["baixa", "media", "alta", "urgente"] as const;
export type PrioridadeManutencao = (typeof PRIORIDADES_MANUTENCAO)[number];

export const RESPONSAVEIS_CUSTO_MANUTENCAO = ["proprietario", "inquilino", "imobiliaria"] as const;
export type ResponsavelCustoManutencao = (typeof RESPONSAVEIS_CUSTO_MANUTENCAO)[number];

export const ESTADOS_MANUTENCAO = [
  "aberta",
  "aguardando_aprovacao",
  "aprovada",
  "em_execucao",
  "concluida",
  "cancelada",
] as const;
export type EstadoManutencao = (typeof ESTADOS_MANUTENCAO)[number];

export const CriarManutencaoSchema = z.object({
  imovel_id: z.number().int().positive("Imóvel é obrigatório"),
  contrato_id: z.number().int().positive("Contrato inválido").nullable().optional(),
  categoria: z.string().trim().min(2, "Categoria obrigatória").max(80).default("geral"),
  descricao: z.string().trim().min(3, "Descrição deve ter ao menos 3 caracteres").max(2000),
  prioridade: z.enum(PRIORIDADES_MANUTENCAO, { error: "Prioridade inválida" }).default("media"),
  responsavel_custo: z.enum(RESPONSAVEIS_CUSTO_MANUTENCAO, {
    error: "Responsável pelo custo inválido",
  }),
  teto_aplicado_centavos: DinheiroStringSchema.optional(),
  prestador_id: z.number().int().positive("Prestador/fornecedor inválido").nullable().optional(),
  fornecedor_pessoa_id: z
    .number()
    .int()
    .positive("Prestador/fornecedor inválido")
    .nullable()
    .optional(),
  observacoes: z.string().trim().max(2000).nullable().optional(),
});

export type CriarManutencaoInput = z.infer<typeof CriarManutencaoSchema>;

export const AtualizarManutencaoSchema = z.object({
  versao: z.number().int().positive("Versão obrigatória"),
  categoria: z.string().trim().min(2).max(80).optional(),
  descricao: z.string().trim().min(3).max(2000).optional(),
  prioridade: z.enum(PRIORIDADES_MANUTENCAO).optional(),
  responsavel_custo: z.enum(RESPONSAVEIS_CUSTO_MANUTENCAO).optional(),
  contrato_id: z.number().int().positive().nullable().optional(),
  observacoes: z.string().trim().max(2000).nullable().optional(),
});

export type AtualizarManutencaoInput = z.infer<typeof AtualizarManutencaoSchema>;

export const FiltroManutencoesSchema = z.object({
  q: z.string().trim().max(120).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
  lixeira: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .default(false),
  imovel_id: z.coerce.number().int().positive().optional(),
  contrato_id: z.coerce.number().int().positive().optional(),
  estado: z.enum(ESTADOS_MANUTENCAO).optional(),
  prioridade: z.enum(PRIORIDADES_MANUTENCAO).optional(),
});

export type FiltroManutencoesInput = z.infer<typeof FiltroManutencoesSchema>;

export const CriarOrcamentoManutencaoSchema = z
  .object({
    fornecedor_pessoa_id: z.number().int().positive("Fornecedor/prestador inválido").optional(),
    prestador_id: z.number().int().positive("Fornecedor/prestador inválido").optional(),
    valor_centavos: DinheiroStringSchema.refine(
      (v) => BigInt(v) > 0n,
      "Valor do orçamento deve ser maior que zero",
    ),
    descricao: z.string().trim().max(1000).nullable().optional(),
  })
  .superRefine((dados, ctx) => {
    if (!dados.fornecedor_pessoa_id && !dados.prestador_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fornecedor_pessoa_id"],
        message: "Fornecedor ou prestador é obrigatório",
      });
    }
  })
  .transform((dados) => ({
    fornecedor_pessoa_id: (dados.fornecedor_pessoa_id ?? dados.prestador_id) as number,
    valor_centavos: dados.valor_centavos,
    descricao: dados.descricao ?? null,
  }));

export type CriarOrcamentoManutencaoInput = z.infer<typeof CriarOrcamentoManutencaoSchema>;

export const AprovarOrcamentoManutencaoSchema = z.object({
  orcamento_id: z.number().int().positive().optional(),
  justificativa: z
    .string()
    .trim()
    .min(3, "Justificativa do proprietário deve ter ao menos 3 caracteres")
    .max(1000),
});

export type AprovarOrcamentoManutencaoInput = z.infer<typeof AprovarOrcamentoManutencaoSchema>;

export const ConcluirManutencaoSchema = z.object({
  vencimento_despesa: z
    .string()
    .refine(ehDataIsoValida, "Data de vencimento inválida (use YYYY-MM-DD)")
    .optional(),
  observacoes: z.string().trim().max(1000).nullable().optional(),
});

export type ConcluirManutencaoInput = z.infer<typeof ConcluirManutencaoSchema>;
