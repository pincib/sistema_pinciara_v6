import { z } from "zod";
import { ehCompetenciaValida, ehDataIsoValida } from "./datas.js";
import { cotasSomamCemPorCento } from "./percentual.js";

export const STATUS_CONTRATO = [
  "pendente",
  "ativo",
  "em_renovacao",
  "encerrado",
  "rescindido",
] as const;
export type StatusContrato = (typeof STATUS_CONTRATO)[number];

export const TIPOS_LOCACAO = ["residencial", "comercial", "temporada", "ambos"] as const;
export type TipoLocacao = (typeof TIPOS_LOCACAO)[number];

export const INDICES_REAJUSTE = ["IGP-M", "IPCA", "IVAR", "INPC"] as const;
export type IndiceReajuste = (typeof INDICES_REAJUSTE)[number];

const DinheiroPositivoSchema = z
  .string({ error: "Valor monetário obrigatório" })
  .trim()
  .regex(/^\d+$/, "Valor monetário deve ser string decimal de centavos")
  .refine((v) => BigInt(v) > 0n, "Valor deve ser maior que zero");

const DinheiroNaoNegativoSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, "Valor monetário deve ser string decimal de centavos");

export const CotaInquilinoInputSchema = z.object({
  pessoa_id: z.number().int().positive("Inquilino inválido"),
  cota_pb: z
    .number()
    .int("Cota deve ser inteiro em pontos-base")
    .min(1, "Cota deve ser maior que zero")
    .max(10000, "Cota máxima é 10000 pontos-base (100%)"),
});

export type CotaInquilinoInput = z.infer<typeof CotaInquilinoInputSchema>;

export const DefinirInquilinosContratoSchema = z.object({
  inquilinos: z
    .array(CotaInquilinoInputSchema)
    .min(1, "Contrato deve ter ao menos um inquilino")
    .refine(
      (lista) => new Set(lista.map((i) => i.pessoa_id)).size === lista.length,
      "Não repita o mesmo inquilino no contrato",
    ),
});

export type DefinirInquilinosContratoInput = z.infer<typeof DefinirInquilinosContratoSchema>;

export const CriarContratoSchema = z
  .object({
    imovel_id: z.number().int().positive("Imóvel inválido"),
    tipo_locacao: z
      .enum(TIPOS_LOCACAO, { error: "Tipo de locação inválido" })
      .default("residencial"),
    inicio: z.string().refine(ehDataIsoValida, "Data de início inválida (use YYYY-MM-DD)"),
    fim: z.string().refine(ehDataIsoValida, "Data de fim inválida (use YYYY-MM-DD)"),
    data_base: z.string().refine(ehDataIsoValida, "Data-base inválida (use YYYY-MM-DD)").optional(),
    dia_vencimento: z
      .number()
      .int("Dia de vencimento deve ser inteiro")
      .min(1, "Dia de vencimento deve estar entre 1 e 31")
      .max(31, "Dia de vencimento deve estar entre 1 e 31"),
    aluguel_centavos: DinheiroPositivoSchema,
    taxa_adm_pb: z
      .number()
      .int("Taxa de administração deve ser inteiro em pontos-base")
      .min(0, "Taxa de administração não pode ser negativa")
      .max(10000, "Taxa de administração máxima é 10000 pontos-base")
      .default(1000),
    indice_reajuste: z.enum(INDICES_REAJUSTE, { error: "Índice inválido" }).default("IGP-M"),
    multa_rescisao_meses: z.number().int().min(0).max(24).default(3),
    multa_rescisao_centavos: DinheiroNaoNegativoSchema.nullable().optional(),
    observacoes: z.string().trim().max(3000).nullable().optional(),
    campos: z.record(z.string(), z.unknown()).default({}),
    inquilinos: z.array(CotaInquilinoInputSchema).optional(),
  })
  .superRefine((dados, ctx) => {
    if (dados.fim < dados.inicio) {
      ctx.addIssue({
        code: "custom",
        path: ["fim"],
        message: "Data de fim não pode ser anterior ao início do contrato",
      });
    }
    if (dados.inquilinos && dados.inquilinos.length > 0) {
      const unicos = new Set(dados.inquilinos.map((i) => i.pessoa_id)).size;
      if (unicos !== dados.inquilinos.length) {
        ctx.addIssue({
          code: "custom",
          path: ["inquilinos"],
          message: "Não repita o mesmo inquilino no contrato",
        });
      }
      if (!cotasSomamCemPorCento(dados.inquilinos.map((i) => i.cota_pb))) {
        ctx.addIssue({
          code: "custom",
          path: ["inquilinos"],
          message: "Partes dos inquilinos devem somar 10000 pontos-base (100%)",
        });
      }
    }
  });

export type CriarContratoInput = z.infer<typeof CriarContratoSchema>;

export const AtualizarContratoSchema = z
  .object({
    versao: z.number().int().positive("Versão obrigatória para atualizar"),
    tipo_locacao: z.enum(TIPOS_LOCACAO).optional(),
    inicio: z.string().refine(ehDataIsoValida, "Data de início inválida").optional(),
    fim: z.string().refine(ehDataIsoValida, "Data de fim inválida").optional(),
    data_base: z.string().refine(ehDataIsoValida, "Data-base inválida").optional(),
    dia_vencimento: z.number().int().min(1).max(31).optional(),
    aluguel_centavos: DinheiroPositivoSchema.optional(),
    taxa_adm_pb: z.number().int().min(0).max(10000).optional(),
    indice_reajuste: z.enum(INDICES_REAJUSTE).optional(),
    multa_rescisao_meses: z.number().int().min(0).max(24).optional(),
    multa_rescisao_centavos: DinheiroNaoNegativoSchema.nullable().optional(),
    status: z.enum(["pendente", "ativo", "em_renovacao", "encerrado"]).optional(),
    observacoes: z.string().trim().max(3000).nullable().optional(),
    campos: z.record(z.string(), z.unknown()).optional(),
  })
  .superRefine((dados, ctx) => {
    if (dados.inicio && dados.fim && dados.fim < dados.inicio) {
      ctx.addIssue({
        code: "custom",
        path: ["fim"],
        message: "Data de fim não pode ser anterior ao início do contrato",
      });
    }
  });

export type AtualizarContratoInput = z.infer<typeof AtualizarContratoSchema>;

export const FiltroContratosSchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(STATUS_CONTRATO).optional(),
  imovel_id: z.coerce.number().int().positive().optional(),
  inquilino_id: z.coerce.number().int().positive().optional(),
  lixeira: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .default(false),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
});

export type FiltroContratosInput = z.infer<typeof FiltroContratosSchema>;

export const TIPOS_GARANTIA = [
  "fiador",
  "caucao",
  "seguro_fianca",
  "titulo_capitalizacao",
  "sem_garantia",
] as const;
export type TipoGarantia = (typeof TIPOS_GARANTIA)[number];

export const STATUS_GARANTIA = ["pendente", "ativa", "liberada", "acionada"] as const;
export type StatusGarantia = (typeof STATUS_GARANTIA)[number];

export const CriarGarantiaSchema = z
  .object({
    tipo: z.enum(TIPOS_GARANTIA, { error: "Tipo de garantia inválido" }),
    status: z.enum(STATUS_GARANTIA).optional(),
    fiador_pessoa_id: z.number().int().positive().nullable().optional(),
    valor_centavos: DinheiroNaoNegativoSchema.nullable().optional(),
    apolice_ou_titulo: z.string().trim().max(120).nullable().optional(),
    seguradora: z.string().trim().max(160).nullable().optional(),
    observacoes: z.string().trim().max(2000).nullable().optional(),
  })
  .superRefine((dados, ctx) => {
    if (dados.tipo === "fiador" && !dados.fiador_pessoa_id) {
      ctx.addIssue({
        code: "custom",
        path: ["fiador_pessoa_id"],
        message: "Informe a pessoa fiadora",
      });
    }
  });

export type CriarGarantiaInput = z.infer<typeof CriarGarantiaSchema>;

export const AtualizarGarantiaSchema = z.object({
  versao: z.number().int().positive("Versão obrigatória para atualizar"),
  tipo: z.enum(TIPOS_GARANTIA).optional(),
  status: z.enum(STATUS_GARANTIA).optional(),
  fiador_pessoa_id: z.number().int().positive().nullable().optional(),
  valor_centavos: DinheiroNaoNegativoSchema.nullable().optional(),
  apolice_ou_titulo: z.string().trim().max(120).nullable().optional(),
  seguradora: z.string().trim().max(160).nullable().optional(),
  observacoes: z.string().trim().max(2000).nullable().optional(),
});

export type AtualizarGarantiaInput = z.infer<typeof AtualizarGarantiaSchema>;

export const CriarIndiceEconomicoSchema = z.object({
  indice: z.enum(INDICES_REAJUSTE, { error: "Índice econômico inválido" }),
  competencia: z
    .string({ error: "Competência obrigatória" })
    .refine(ehCompetenciaValida, "Competência deve estar no formato AAAA-MM"),
  variacao_pb: z
    .number({ error: "Variação em pontos-base obrigatória" })
    .int("Variação deve ser inteiro em pontos-base")
    .min(-10000, "Variação mínima é -10000 pb (-100%)")
    .max(100000, "Variação acima do limite"),
  acumulado_12m_pb: z
    .number()
    .int("Acumulado 12m deve ser inteiro em pontos-base")
    .min(-10000)
    .max(200000)
    .nullable()
    .optional(),
});

export type CriarIndiceEconomicoInput = z.infer<typeof CriarIndiceEconomicoSchema>;

export const FiltroIndicesEconomicosSchema = z.object({
  indice: z.enum(INDICES_REAJUSTE).optional(),
  competencia: z.string().refine(ehCompetenciaValida, "Competência inválida").optional(),
});

export type FiltroIndicesEconomicosInput = z.infer<typeof FiltroIndicesEconomicosSchema>;

export const AplicarReajusteSchema = z.object({
  competencia: z
    .string({ error: "Competência obrigatória" })
    .refine(ehCompetenciaValida, "Competência deve estar no formato AAAA-MM"),
  indice: z.enum(INDICES_REAJUSTE).optional(),
  permitir_deflacao: z.boolean().default(false),
});

export type AplicarReajusteInput = z.infer<typeof AplicarReajusteSchema>;

export const AReajustarQuerySchema = z.object({
  horizonte: z.coerce.number().int().min(1).max(365).default(60),
});

export type AReajustarQueryInput = z.infer<typeof AReajustarQuerySchema>;

export const TIPOS_EVENTO_CONTRATO = [
  "criado",
  "ativacao",
  "garantia",
  "aditivo",
  "reajuste",
  "renovacao",
  "rescisao",
  "status",
] as const;
export type TipoEventoContrato = (typeof TIPOS_EVENTO_CONTRATO)[number];

export const CriarAditivoSchema = z.object({
  versao: z.number().int().positive("Versão obrigatória para registrar aditivo"),
  data_evento: z
    .string()
    .refine(ehDataIsoValida, "Data do aditivo inválida (use YYYY-MM-DD)")
    .optional(),
  descricao: z.string().trim().min(3, "Descrição obrigatória (mín. 3 caracteres)").max(2000),
  novo_fim: z
    .string()
    .refine(ehDataIsoValida, "Nova data de término inválida (use YYYY-MM-DD)")
    .optional(),
  novo_aluguel_centavos: DinheiroPositivoSchema.optional(),
  novo_dia_vencimento: z.number().int().min(1).max(31).optional(),
  nova_taxa_adm_pb: z.number().int().min(0).max(10000).optional(),
});

export type CriarAditivoInput = z.infer<typeof CriarAditivoSchema>;

export const SimularRescisaoSchema = z.object({
  data_rescisao: z
    .string({ error: "Data de rescisão obrigatória" })
    .refine(ehDataIsoValida, "Data de rescisão inválida (use YYYY-MM-DD)"),
});

export type SimularRescisaoInput = z.infer<typeof SimularRescisaoSchema>;

export const RescindirContratoSchema = z.object({
  versao: z.number().int().positive().optional(),
  data_rescisao: z
    .string({ error: "Data de rescisão obrigatória" })
    .refine(ehDataIsoValida, "Data de rescisão inválida (use YYYY-MM-DD)"),
  motivo: z.string().trim().max(1000).optional(),
});

export type RescindirContratoInput = z.infer<typeof RescindirContratoSchema>;

export const AtualizarModeloContratoSchema = z
  .object({
    titulo: z.string().trim().min(2, "Título obrigatório").max(160).optional(),
    texto: z.string().trim().min(10, "Texto do modelo muito curto").max(50000).optional(),
    restaurar_original: z.boolean().default(false),
  })
  .refine(
    (d) => d.restaurar_original || d.texto !== undefined,
    "Informe o texto atualizado ou restaurar_original = true",
  );

export type AtualizarModeloContratoInput = z.infer<typeof AtualizarModeloContratoSchema>;

export const ModeloPdfQuerySchema = z.object({
  modeloId: z.coerce.number().int().positive().optional(),
});

export type ModeloPdfQueryInput = z.infer<typeof ModeloPdfQuerySchema>;
