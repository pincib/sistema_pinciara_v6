import { z } from "zod";
import { ehCompetenciaValida, ehDataIsoValida } from "./datas.js";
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

export const TIPOS_VISTORIA = ["entrada", "saida", "cautelar", "rotina"] as const;
export type TipoVistoria = (typeof TIPOS_VISTORIA)[number];

export const ESTADOS_VISTORIA = ["rascunho", "emitida", "contestada", "encerrada"] as const;
export type EstadoVistoria = (typeof ESTADOS_VISTORIA)[number];

export const ESTADOS_ITEM_VISTORIA = [
  "excelente",
  "bom",
  "regular",
  "ruim",
  "danificado",
  "faltante",
] as const;
export type EstadoItemVistoria = (typeof ESTADOS_ITEM_VISTORIA)[number];

export const CriarVistoriaSchema = z
  .object({
    imovel_id: z.number().int().positive("Imóvel é obrigatório"),
    contrato_id: z.number().int().positive("Contrato inválido").nullable().optional(),
    tipo: z.enum(TIPOS_VISTORIA, { error: "Tipo de vistoria inválido" }),
    data: z.string().refine(ehDataIsoValida, "Data da vistoria inválida (use YYYY-MM-DD)"),
    observacoes: z.string().trim().max(2000).nullable().optional(),
  })
  .superRefine((dados, ctx) => {
    if ((dados.tipo === "entrada" || dados.tipo === "saida") && !dados.contrato_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["contrato_id"],
        message: `Vistoria de ${dados.tipo} exige contrato vinculado`,
      });
    }
  });

export type CriarVistoriaInput = z.infer<typeof CriarVistoriaSchema>;

export const AtualizarVistoriaSchema = z.object({
  versao: z.number().int().positive("Versão obrigatória"),
  data: z.string().refine(ehDataIsoValida, "Data inválida (use YYYY-MM-DD)").optional(),
  contrato_id: z.number().int().positive().nullable().optional(),
  estado: z.enum(ESTADOS_VISTORIA).optional(),
  observacoes: z.string().trim().max(2000).nullable().optional(),
});

export type AtualizarVistoriaInput = z.infer<typeof AtualizarVistoriaSchema>;

export const FiltroVistoriasSchema = z.object({
  q: z.string().trim().max(120).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
  lixeira: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .default(false),
  imovel_id: z.coerce.number().int().positive().optional(),
  contrato_id: z.coerce.number().int().positive().optional(),
  tipo: z.enum(TIPOS_VISTORIA).optional(),
  estado: z.enum(ESTADOS_VISTORIA).optional(),
});

export type FiltroVistoriasInput = z.infer<typeof FiltroVistoriasSchema>;

export const ItemVistoriaInputSchema = z.object({
  comodo: z.string().trim().min(1, "Cômodo é obrigatório").max(120),
  item: z.string().trim().min(1, "Item é obrigatório").max(160),
  estado: z.enum(ESTADOS_ITEM_VISTORIA, { error: "Estado do item inválido" }),
  observacao: z.string().trim().max(1000).nullable().optional(),
  anexo_ids: z.array(z.number().int().positive()).max(20).default([]),
});

export type ItemVistoriaInput = z.infer<typeof ItemVistoriaInputSchema>;

export const AdicionarItensVistoriaSchema = z.union([
  ItemVistoriaInputSchema.transform((item) => ({ itens: [item] })),
  z.object({
    itens: z.array(ItemVistoriaInputSchema).min(1, "Informe ao menos um item").max(200),
  }),
]);

export type AdicionarItensVistoriaInput = z.infer<typeof AdicionarItensVistoriaSchema>;

export const ContestarVistoriaSchema = z
  .object({
    texto: z
      .string()
      .trim()
      .min(3, "Contestação deve ter ao menos 3 caracteres")
      .max(3000)
      .optional(),
    motivo: z.string().trim().min(3, "Motivo deve ter ao menos 3 caracteres").max(3000).optional(),
  })
  .superRefine((dados, ctx) => {
    if (!dados.texto && !dados.motivo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["texto"],
        message: "Texto da contestação é obrigatório",
      });
    }
  })
  .transform((dados) => ({
    texto: (dados.texto ?? dados.motivo) as string,
  }));

export type ContestarVistoriaInput = z.infer<typeof ContestarVistoriaSchema>;

export const CompararVistoriasQuerySchema = z.object({
  entrada: z.coerce.number().int().positive("ID da vistoria de entrada inválido"),
  saida: z.coerce.number().int().positive("ID da vistoria de saída inválido"),
});

export type CompararVistoriasQueryInput = z.infer<typeof CompararVistoriasQuerySchema>;

export const ESTADOS_SEGURO = ["ativo", "a_vencer", "vencido", "cancelado"] as const;
export type EstadoSeguro = (typeof ESTADOS_SEGURO)[number];

export const ESTADOS_SINISTRO = ["aberto", "liquidado", "recusado"] as const;
export type EstadoSinistro = (typeof ESTADOS_SINISTRO)[number];

export const CriarSeguroSchema = z
  .object({
    imovel_id: z.number().int().positive("Imóvel é obrigatório"),
    contrato_id: z.number().int().positive("Contrato inválido").nullable().optional(),
    seguradora: z.string().trim().min(2, "Seguradora obrigatória").max(160),
    apolice: z.string().trim().min(2, "Apólice obrigatória").max(120),
    vigencia_inicio: z.string().refine(ehDataIsoValida, "Data de início inválida (use YYYY-MM-DD)"),
    vigencia_fim: z.string().refine(ehDataIsoValida, "Data de fim inválida (use YYYY-MM-DD)"),
    cobertura_centavos: DinheiroStringSchema.refine(
      (v) => BigInt(v) > 0n,
      "Cobertura deve ser maior que zero",
    ),
    premio_centavos: DinheiroStringSchema.refine(
      (v) => BigInt(v) > 0n,
      "Prêmio deve ser maior que zero",
    ),
    observacoes: z.string().trim().max(2000).nullable().optional(),
  })
  .superRefine((dados, ctx) => {
    if (dados.vigencia_fim <= dados.vigencia_inicio) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["vigencia_fim"],
        message: "Vigência final deve ser posterior à vigência inicial",
      });
    }
  });

export type CriarSeguroInput = z.infer<typeof CriarSeguroSchema>;

export const AtualizarSeguroSchema = z
  .object({
    versao: z.number().int().positive("Versão obrigatória"),
    contrato_id: z.number().int().positive().nullable().optional(),
    seguradora: z.string().trim().min(2).max(160).optional(),
    apolice: z.string().trim().min(2).max(120).optional(),
    vigencia_inicio: z.string().refine(ehDataIsoValida).optional(),
    vigencia_fim: z.string().refine(ehDataIsoValida).optional(),
    cobertura_centavos: DinheiroStringSchema.refine((v) => BigInt(v) > 0n).optional(),
    premio_centavos: DinheiroStringSchema.refine((v) => BigInt(v) > 0n).optional(),
    observacoes: z.string().trim().max(2000).nullable().optional(),
  })
  .superRefine((dados, ctx) => {
    if (
      dados.vigencia_inicio &&
      dados.vigencia_fim &&
      dados.vigencia_fim <= dados.vigencia_inicio
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["vigencia_fim"],
        message: "Vigência final deve ser posterior à vigência inicial",
      });
    }
  });

export type AtualizarSeguroInput = z.infer<typeof AtualizarSeguroSchema>;

export const FiltroSegurosSchema = z.object({
  q: z.string().trim().max(120).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
  lixeira: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .default(false),
  imovel_id: z.coerce.number().int().positive().optional(),
  contrato_id: z.coerce.number().int().positive().optional(),
  estado: z.enum(ESTADOS_SEGURO).optional(),
});

export type FiltroSegurosInput = z.infer<typeof FiltroSegurosSchema>;

export const SegurosAVencerQuerySchema = z.object({
  dias: z.coerce.number().int().min(0).max(365).default(30),
});

export type SegurosAVencerQueryInput = z.infer<typeof SegurosAVencerQuerySchema>;

export const CriarSinistroSeguroSchema = z.object({
  numero: z.string().trim().min(1).max(80).optional(),
  data_ocorrencia: z
    .string()
    .refine(ehDataIsoValida, "Data da ocorrência inválida (use YYYY-MM-DD)"),
  descricao: z.string().trim().min(3, "Descrição deve ter ao menos 3 caracteres").max(2000),
  valor_reclamado_centavos: DinheiroStringSchema.default("0"),
});

export type CriarSinistroSeguroInput = z.infer<typeof CriarSinistroSeguroSchema>;

export const RenovarSeguroSchema = z
  .object({
    vigencia_inicio: z.string().refine(ehDataIsoValida, "Data de início inválida"),
    vigencia_fim: z.string().refine(ehDataIsoValida, "Data de fim inválida"),
    apolice: z.string().trim().min(2).max(120).optional(),
    seguradora: z.string().trim().min(2).max(160).optional(),
    cobertura_centavos: DinheiroStringSchema.refine((v) => BigInt(v) > 0n).optional(),
    premio_centavos: DinheiroStringSchema.refine((v) => BigInt(v) > 0n).optional(),
  })
  .superRefine((dados, ctx) => {
    if (dados.vigencia_fim <= dados.vigencia_inicio) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["vigencia_fim"],
        message: "Vigência final deve ser posterior à vigência inicial",
      });
    }
  });

export type RenovarSeguroInput = z.infer<typeof RenovarSeguroSchema>;

export const CancelarSeguroSchema = z.object({
  motivo: z.string().trim().min(3, "Motivo deve ter ao menos 3 caracteres").max(1000).optional(),
});

export type CancelarSeguroInput = z.infer<typeof CancelarSeguroSchema>;

export const TIPOS_TRIBUTO_IMOVEL = ["iptu", "taxa_lixo", "funesbom", "condominio"] as const;
export type TipoTributoImovel = (typeof TIPOS_TRIBUTO_IMOVEL)[number];

export const CriarTributoSchema = z.object({
  imovel_id: z.number().int().positive("Imóvel é obrigatório"),
  tipo: z.enum(TIPOS_TRIBUTO_IMOVEL, { error: "Tipo de tributo inválido" }),
  exercicio: z.number().int().min(2000).max(2100),
  numero_cota: z.number().int().min(1).max(24).default(1),
  competencia: z
    .string()
    .refine(ehCompetenciaValida, "Competência inválida (use YYYY-MM)")
    .optional(),
  vencimento: z.string().refine(ehDataIsoValida, "Vencimento inválido (use YYYY-MM-DD)"),
  valor_centavos: DinheiroStringSchema.refine(
    (v) => BigInt(v) > 0n,
    "Valor do tributo deve ser maior que zero",
  ),
  pago_em: z.string().refine(ehDataIsoValida, "Data de pagamento inválida").nullable().optional(),
  comprovante_anexo_id: z.number().int().positive().nullable().optional(),
  observacoes: z.string().trim().max(1000).nullable().optional(),
});

export type CriarTributoInput = z.infer<typeof CriarTributoSchema>;

export const FiltroTributosSchema = z.object({
  imovel_id: z.coerce.number().int().positive().optional(),
  tipo: z.enum(TIPOS_TRIBUTO_IMOVEL).optional(),
  exercicio: z.coerce.number().int().min(2000).max(2100).optional(),
  competencia: z.string().refine(ehCompetenciaValida).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(50),
});

export type FiltroTributosInput = z.infer<typeof FiltroTributosSchema>;

export const CriarIptuParceladoSchema = z.object({
  imovel_id: z.number().int().positive("Imóvel é obrigatório"),
  exercicio: z.number().int().min(2000).max(2100),
  valor_total_centavos: DinheiroStringSchema.refine(
    (v) => BigInt(v) > 0n,
    "Valor total do IPTU deve ser maior que zero",
  ),
  quantidade_cotas: z.number().int().min(1).max(24),
  competencia_inicial: z
    .string()
    .refine(ehCompetenciaValida, "Competência inicial inválida (use YYYY-MM)"),
  dia_vencimento: z.number().int().min(1).max(31).default(10),
  observacoes: z.string().trim().max(1000).nullable().optional(),
});

export type CriarIptuParceladoInput = z.infer<typeof CriarIptuParceladoSchema>;

export const RelatorioTributosQuerySchema = z.object({
  competencia: z.string().refine(ehCompetenciaValida).optional(),
  exercicio: z.coerce.number().int().min(2000).max(2100).optional(),
  imovel_id: z.coerce.number().int().positive().optional(),
  tipo: z.enum(TIPOS_TRIBUTO_IMOVEL).optional(),
});

export type RelatorioTributosQueryInput = z.infer<typeof RelatorioTributosQuerySchema>;

export const CONCESSIONARIAS_TITULARIDADE = ["luz", "agua", "gas", "outra"] as const;
export type ConcessionariaTitularidade = (typeof CONCESSIONARIAS_TITULARIDADE)[number];

export const ESTADOS_TROCA_TITULARIDADE = [
  "pendente",
  "em_andamento",
  "concluida",
  "indeferida",
] as const;
export type EstadoTrocaTitularidade = (typeof ESTADOS_TROCA_TITULARIDADE)[number];

export const CriarTrocaTitularidadeSchema = z.object({
  imovel_id: z.number().int().positive("Imóvel é obrigatório"),
  contrato_id: z.number().int().positive("Contrato é obrigatório"),
  concessionaria: z.enum(CONCESSIONARIAS_TITULARIDADE, { error: "Concessionária inválida" }),
  protocolo: z.string().trim().min(1).max(120).nullable().optional(),
  observacoes: z.string().trim().max(1000).nullable().optional(),
});

export type CriarTrocaTitularidadeInput = z.infer<typeof CriarTrocaTitularidadeSchema>;

export const FiltroTrocasTitularidadeSchema = z.object({
  imovel_id: z.coerce.number().int().positive().optional(),
  contrato_id: z.coerce.number().int().positive().optional(),
  concessionaria: z.enum(CONCESSIONARIAS_TITULARIDADE).optional(),
  estado: z.enum(ESTADOS_TROCA_TITULARIDADE).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
});

export type FiltroTrocasTitularidadeInput = z.infer<typeof FiltroTrocasTitularidadeSchema>;

export const AlterarStatusTrocaTitularidadeSchema = z
  .object({
    estado: z.enum(ESTADOS_TROCA_TITULARIDADE, { error: "Estado inválido" }),
    protocolo: z.string().trim().min(1).max(120).optional(),
    justificativa: z.string().trim().max(1000).optional(),
  })
  .superRefine((dados, ctx) => {
    if (dados.estado === "indeferida" && (!dados.justificativa || dados.justificativa.length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["justificativa"],
        message: "Indeferimento exige justificativa com ao menos 3 caracteres",
      });
    }
  });

export type AlterarStatusTrocaTitularidadeInput = z.infer<
  typeof AlterarStatusTrocaTitularidadeSchema
>;
