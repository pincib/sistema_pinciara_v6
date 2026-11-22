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

export const FORMAS_PAGAMENTO_BAIXA = [
  "pix",
  "ted",
  "boleto",
  "dinheiro",
  "transferencia",
  "cheque",
  "outro",
] as const;
export type FormaPagamentoBaixa = (typeof FORMAS_PAGAMENTO_BAIXA)[number];

export const STATUS_BAIXA = ["ativa", "estornada"] as const;
export type StatusBaixa = (typeof STATUS_BAIXA)[number];

export const TIPOS_RAZAO = [
  "recebimento_aluguel",
  "estorno",
  "repasse_proprietario",
  "despesa_imovel",
  "ajuste",
] as const;
export type TipoRazao = (typeof TIPOS_RAZAO)[number];

const centavosPositivoSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, "Valor pago deve ser string decimal positiva de centavos")
  .refine((v) => BigInt(v) > 0n, "Valor pago deve ser maior que zero");

export const BaixarCobrancaSchema = z
  .object({
    data_pagamento: z.string().refine(ehDataIsoValida, "Data de pagamento inválida").optional(),
    dataPagamento: z.string().refine(ehDataIsoValida, "Data de pagamento inválida").optional(),
    valor_pago_centavos: centavosPositivoSchema.optional(),
    valorPagoCentavos: centavosPositivoSchema.optional(),
    forma: z.enum(FORMAS_PAGAMENTO_BAIXA, { error: "Forma de pagamento inválida" }),
    observacoes: z.string().trim().max(500).optional(),
  })
  .superRefine((dados, ctx) => {
    if (!dados.data_pagamento && !dados.dataPagamento) {
      ctx.addIssue({
        code: "custom",
        path: ["data_pagamento"],
        message: "Data de pagamento obrigatória",
      });
    }
    if (!dados.valor_pago_centavos && !dados.valorPagoCentavos) {
      ctx.addIssue({
        code: "custom",
        path: ["valor_pago_centavos"],
        message: "Valor pago em centavos obrigatório",
      });
    }
  })
  .transform((dados) => ({
    data_pagamento: (dados.data_pagamento ?? dados.dataPagamento) as string,
    valor_pago_centavos: (dados.valor_pago_centavos ?? dados.valorPagoCentavos) as string,
    forma: dados.forma,
    observacoes: dados.observacoes,
  }));

export type BaixarCobrancaInput = z.infer<typeof BaixarCobrancaSchema>;

export const EstornarBaixaSchema = z.object({
  motivo: z.string().trim().min(3, "Motivo do estorno deve ter pelo menos 3 caracteres").max(500),
});

export type EstornarBaixaInput = z.infer<typeof EstornarBaixaSchema>;

export const FiltroRazaoSchema = z.object({
  competencia: z.string().refine(ehCompetenciaValida, "Competência inválida").optional(),
  tipo: z.enum(TIPOS_RAZAO).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
});

export type FiltroRazaoInput = z.infer<typeof FiltroRazaoSchema>;

const centavosNaoNegativoSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, "Valor em centavos deve ser inteiro não negativo");

export const FiltroIrrfQuerySchema = z.object({
  vigencia_inicio: z.string().refine(ehDataIsoValida, "Data de vigência inválida").optional(),
});

export type FiltroIrrfQueryInput = z.infer<typeof FiltroIrrfQuerySchema>;

export const FaixaIrrfItemSchema = z.object({
  limite_inferior_centavos: centavosNaoNegativoSchema,
  limite_superior_centavos: centavosNaoNegativoSchema.nullable(),
  aliquota_pb: z.number().int().min(0).max(10000),
  deducao_centavos: centavosNaoNegativoSchema,
});

export const CriarVigenciaIrrfSchema = z
  .object({
    vigencia_inicio: z.string().refine(ehDataIsoValida, "Data de início de vigência inválida"),
    faixas: z.array(FaixaIrrfItemSchema).min(1, "Informe ao menos uma faixa de IRRF").max(20),
  })
  .superRefine((dados, ctx) => {
    for (let i = 0; i < dados.faixas.length; i++) {
      const f = dados.faixas[i];
      if (!f) continue;
      const inf = BigInt(f.limite_inferior_centavos);
      const sup = f.limite_superior_centavos !== null ? BigInt(f.limite_superior_centavos) : null;
      if (sup !== null && sup < inf) {
        ctx.addIssue({
          code: "custom",
          path: ["faixas", i, "limite_superior_centavos"],
          message: "Limite superior não pode ser menor que o inferior",
        });
      }
      if (sup === null && i < dados.faixas.length - 1) {
        ctx.addIssue({
          code: "custom",
          path: ["faixas", i, "limite_superior_centavos"],
          message: "Somente a última faixa pode não ter limite superior",
        });
      }
      if (i > 0) {
        const prev = dados.faixas[i - 1];
        if (prev?.limite_superior_centavos !== null && prev) {
          const prevSup = BigInt(prev.limite_superior_centavos);
          if (inf <= prevSup) {
            ctx.addIssue({
              code: "custom",
              path: ["faixas", i, "limite_inferior_centavos"],
              message: "Limites das faixas devem estar em ordem crescente sem sobreposição",
            });
          }
        }
      }
    }
  });

export type CriarVigenciaIrrfInput = z.infer<typeof CriarVigenciaIrrfSchema>;

export const STATUS_REPASSE = ["previsto", "autorizado", "transferido", "cancelado"] as const;
export type StatusRepasse = (typeof STATUS_REPASSE)[number];

export const FiltroRepassesSchema = z.object({
  competencia: z.string().refine(ehCompetenciaValida, "Competência inválida").optional(),
  status: z.enum(STATUS_REPASSE).optional(),
  proprietarioId: z.coerce.number().int().positive().optional(),
  cobrancaId: z.coerce.number().int().positive().optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
});

export type FiltroRepassesInput = z.infer<typeof FiltroRepassesSchema>;

export const TransferirRepasseSchema = z.object({
  data_transferencia: z
    .string()
    .refine(ehDataIsoValida, "Data de transferência inválida")
    .optional(),
  observacoes: z.string().trim().max(500).optional(),
});

export type TransferirRepasseInput = z.infer<typeof TransferirRepasseSchema>;

export const CATEGORIAS_DESPESA = [
  "iptu",
  "condominio",
  "agua",
  "energia",
  "seguro",
  "manutencao",
  "taxa",
  "outra",
] as const;
export type CategoriaDespesa = (typeof CATEGORIAS_DESPESA)[number];

export const STATUS_DESPESA = ["aberta", "paga", "cancelada"] as const;
export type StatusDespesa = (typeof STATUS_DESPESA)[number];

export const FiltroDespesasSchema = z.object({
  imovelId: z.coerce.number().int().positive().optional(),
  contratoId: z.coerce.number().int().positive().optional(),
  competencia: z.string().refine(ehCompetenciaValida, "Competência inválida").optional(),
  status: z.enum(STATUS_DESPESA).optional(),
  categoria: z.enum(CATEGORIAS_DESPESA).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
});

export type FiltroDespesasInput = z.infer<typeof FiltroDespesasSchema>;

const centavosEstritamentePositivo = z
  .string({ error: "Valor em centavos obrigatório" })
  .trim()
  .regex(/^\d+$/, "Valor em centavos deve ser inteiro positivo")
  .refine((v) => BigInt(v) > 0n, "Valor deve ser maior que zero");

export const CriarDespesaSchema = z
  .object({
    imovel_id: z.coerce.number().int().positive("Imóvel obrigatório"),
    contrato_id: z.coerce.number().int().positive().nullable().optional(),
    categoria: z.enum(CATEGORIAS_DESPESA, { error: "Categoria de despesa inválida" }),
    descricao: z.string().trim().min(2, "Descrição obrigatória").max(240),
    valor_centavos: centavosEstritamentePositivo,
    vencimento: z.string().refine(ehDataIsoValida, "Data de vencimento inválida"),
    competencia: z.string().refine(ehCompetenciaValida, "Competência inválida").optional(),
    favorecido: z.string().trim().min(2, "Favorecido obrigatório").max(160),
    favorecido_id: z.coerce.number().int().positive().nullable().optional(),
    recobrar: z.boolean().default(false),
    observacoes: z.string().trim().max(500).optional(),
  })
  .superRefine((dados, ctx) => {
    if (dados.recobrar && !dados.contrato_id) {
      ctx.addIssue({
        code: "custom",
        path: ["contrato_id"],
        message: "Contrato obrigatório quando a despesa é marcada para recobrança",
      });
    }
  });

export type CriarDespesaInput = z.infer<typeof CriarDespesaSchema>;

export const PagarDespesaSchema = z.object({
  data_pagamento: z.string().refine(ehDataIsoValida, "Data de pagamento inválida").optional(),
  observacoes: z.string().trim().max(500).optional(),
});

export type PagarDespesaInput = z.infer<typeof PagarDespesaSchema>;

export const CancelarDespesaSchema = z.object({
  motivo: z.string().trim().min(3, "Motivo deve ter pelo menos 3 caracteres").max(500),
});

export type CancelarDespesaInput = z.infer<typeof CancelarDespesaSchema>;

export const CriarDespesasRecorrentesSchema = z
  .object({
    imovel_id: z.coerce.number().int().positive("Imóvel obrigatório"),
    contrato_id: z.coerce.number().int().positive().nullable().optional(),
    categoria: z.enum(CATEGORIAS_DESPESA, { error: "Categoria de despesa inválida" }),
    descricao: z.string().trim().min(2, "Descrição obrigatória").max(240),
    valor_centavos: centavosEstritamentePositivo,
    favorecido: z.string().trim().min(2, "Favorecido obrigatório").max(160),
    favorecido_id: z.coerce.number().int().positive().nullable().optional(),
    recobrar: z.boolean().default(false),
    competencia_inicio: z.string().refine(ehCompetenciaValida, "Competência inicial inválida"),
    dia_vencimento: z.coerce.number().int().min(1).max(31),
    quantidade_meses: z.coerce.number().int().min(2).max(24),
    observacoes: z.string().trim().max(500).optional(),
  })
  .superRefine((dados, ctx) => {
    if (dados.recobrar && !dados.contrato_id) {
      ctx.addIssue({
        code: "custom",
        path: ["contrato_id"],
        message: "Contrato obrigatório quando a despesa é marcada para recobrança",
      });
    }
  });

export type CriarDespesasRecorrentesInput = z.infer<typeof CriarDespesasRecorrentesSchema>;

export const ETAPAS_REGUA = ["D-5", "D0", "D+3", "D+10"] as const;
export type EtapaRegua = (typeof ETAPAS_REGUA)[number];

export const FAIXAS_AGING = ["1-5", "6-15", "16-30", "31-60", "61-120", "121+"] as const;
export type FaixaAging = (typeof FAIXAS_AGING)[number];

export const FiltroInadimplenciaSchema = z.object({
  data_referencia: z.string().refine(ehDataIsoValida, "Data de referência inválida").optional(),
});

export type FiltroInadimplenciaInput = z.infer<typeof FiltroInadimplenciaSchema>;

export const ExecutarReguaSchema = z.object({
  data_referencia: z.string().refine(ehDataIsoValida, "Data de referência inválida").optional(),
  competencia: z.string().refine(ehCompetenciaValida, "Competência inválida").optional(),
});

export type ExecutarReguaInput = z.infer<typeof ExecutarReguaSchema>;

export const FiltroReguaSchema = z.object({
  etapa: z.enum(ETAPAS_REGUA).optional(),
  cobrancaId: z.coerce.number().int().positive().optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
});

export type FiltroReguaInput = z.infer<typeof FiltroReguaSchema>;

export const STATUS_FECHAMENTO = ["aberto", "fechado", "reaberto"] as const;
export type StatusFechamento = (typeof STATUS_FECHAMENTO)[number];

export const FecharMesSchema = z.object({
  justificativa: z.string().trim().max(500).optional(),
});

export type FecharMesInput = z.infer<typeof FecharMesSchema>;

export const ReabrirMesSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(5, "Motivo da reabertura deve ter pelo menos 5 caracteres")
    .max(500),
});

export type ReabrirMesInput = z.infer<typeof ReabrirMesSchema>;

export const MARCAS_GRADE = ["PROP", "NT", "DAP"] as const;
export type MarcaGrade = (typeof MARCAS_GRADE)[number];

export const FiltroGradeQuerySchema = z.object({
  ano: z.coerce.number().int().min(2000).max(2100).optional(),
});

export type FiltroGradeQueryInput = z.infer<typeof FiltroGradeQuerySchema>;

export const MarcarGradeSchema = z.object({
  contrato_id: z.coerce.number().int().positive("Contrato inválido"),
  competencia: z.string().refine(ehCompetenciaValida, "Competência deve estar no formato AAAA-MM"),
  marca: z.enum(MARCAS_GRADE, { error: "Marca deve ser PROP, NT ou DAP" }).nullable(),
  observacao: z.string().trim().max(240).optional(),
});

export type MarcarGradeInput = z.infer<typeof MarcarGradeSchema>;
