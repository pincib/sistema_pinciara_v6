import { z } from "zod";
import { ehDataIsoValida } from "./datas.js";
import { normalizarTelefoneBr } from "./documentos.js";
import { DinheiroStringSchema } from "./pessoas.schemas.js";

export const TIPOS_REGISTRO_LEAD = ["lead", "contato"] as const;
export type TipoRegistroLead = (typeof TIPOS_REGISTRO_LEAD)[number];

export const ETAPAS_FUNIL = [
  "novo",
  "contato",
  "visita",
  "proposta",
  "negociacao",
  "ganho",
  "perdido",
] as const;
export type EtapaFunil = (typeof ETAPAS_FUNIL)[number];

export const MOTIVOS_PERDA_LEAD = [
  "preco",
  "localizacao",
  "comprou_outro",
  "desistiu",
  "sem_contato",
  "outro",
] as const;
export type MotivoPerdaLead = (typeof MOTIVOS_PERDA_LEAD)[number];

export const STATUS_SLA_LEAD = ["pendente", "cumprido", "estourado"] as const;
export type StatusSlaLead = (typeof STATUS_SLA_LEAD)[number];

export const NIVEIS_INTERESSE_IMOVEL = ["alto", "medio", "baixo"] as const;
export type NivelInteresseImovel = (typeof NIVEIS_INTERESSE_IMOVEL)[number];

function normalizarTelefoneOpcional(valor: string | null | undefined): string | null | undefined {
  if (valor === undefined) {
    return undefined;
  }
  if (valor === null || valor.trim() === "") {
    return null;
  }
  return normalizarTelefoneBr(valor);
}

export const LeadImovelInputSchema = z.object({
  imovel_id: z.number().int().positive("Imóvel inválido"),
  prioridade: z.number().int().positive("Prioridade deve ser >= 1").optional(),
  interesse: z.enum(NIVEIS_INTERESSE_IMOVEL).default("medio"),
});

export type LeadImovelInput = z.infer<typeof LeadImovelInputSchema>;

function validarImoveisUnicos(imoveis: LeadImovelInput[], ctx: z.RefinementCtx): void {
  const vistos = new Set<number>();
  for (const [i, im] of imoveis.entries()) {
    if (vistos.has(im.imovel_id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["imoveis", i, "imovel_id"],
        message: "Imóvel repetido na lista de interesse",
      });
    }
    vistos.add(im.imovel_id);
  }
}

function validarTelefoneSeInformado(
  telefone: string | null | undefined,
  ctx: z.RefinementCtx,
): void {
  if (telefone === undefined || telefone === null || telefone.trim() === "") {
    return;
  }
  try {
    normalizarTelefoneBr(telefone);
  } catch (err) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["telefone"],
      message: err instanceof Error ? err.message : "Telefone inválido",
    });
  }
}

export const CriarLeadSchema = z
  .object({
    tipo_registro: z.enum(TIPOS_REGISTRO_LEAD).optional(),
    nome: z.string().trim().min(1, "Nome é obrigatório").max(180),
    telefone: z.string().trim().nullable().optional(),
    email: z.string().trim().email("E-mail inválido").nullable().optional(),
    portal_origem_id: z.number().int().positive("Portal inválido").nullable().optional(),
    corretor_id: z.number().int().positive("Corretor inválido").nullable().optional(),
    orcamento_centavos: DinheiroStringSchema.nullable().optional(),
    preferencias: z.string().trim().max(1000).nullable().optional(),
    imoveis: z.array(LeadImovelInputSchema).default([]),
    campos: z.record(z.string(), z.unknown()).default({}),
  })
  .superRefine((dados, ctx) => {
    validarImoveisUnicos(dados.imoveis, ctx);
    validarTelefoneSeInformado(dados.telefone, ctx);
  })
  .transform((dados) => ({
    ...dados,
    telefone: normalizarTelefoneOpcional(dados.telefone) ?? null,
    email: dados.email ? dados.email.toLowerCase() : null,
  }));

export type CriarLeadInput = z.infer<typeof CriarLeadSchema>;

export const AtualizarLeadSchema = z
  .object({
    versao: z.number().int().positive("Versão obrigatória"),
    nome: z.string().trim().min(1, "Nome é obrigatório").max(180).optional(),
    telefone: z.string().trim().nullable().optional(),
    email: z.string().trim().email("E-mail inválido").nullable().optional(),
    portal_origem_id: z.number().int().positive("Portal inválido").nullable().optional(),
    corretor_id: z.number().int().positive("Corretor inválido").nullable().optional(),
    orcamento_centavos: DinheiroStringSchema.nullable().optional(),
    preferencias: z.string().trim().max(1000).nullable().optional(),
    imoveis: z.array(LeadImovelInputSchema).optional(),
    campos: z.record(z.string(), z.unknown()).optional(),
  })
  .superRefine((dados, ctx) => {
    if (dados.imoveis) {
      validarImoveisUnicos(dados.imoveis, ctx);
    }
    validarTelefoneSeInformado(dados.telefone, ctx);
  })
  .transform((dados) => ({
    ...dados,
    ...(dados.telefone !== undefined
      ? { telefone: normalizarTelefoneOpcional(dados.telefone) }
      : {}),
    ...(dados.email !== undefined ? { email: dados.email ? dados.email.toLowerCase() : null } : {}),
  }));

export type AtualizarLeadInput = z.infer<typeof AtualizarLeadSchema>;

export const CorrigirLeadSchema = z
  .object({
    versao: z.number().int().positive("Versão inválida").optional(),
    nome: z.string().trim().min(1, "Nome é obrigatório").max(180).optional(),
    telefone: z.string().trim().nullable().optional(),
    email: z.string().trim().email("E-mail inválido").nullable().optional(),
    portal_origem_id: z.number().int().positive("Portal inválido").nullable().optional(),
    orcamento_centavos: DinheiroStringSchema.nullable().optional(),
    preferencias: z.string().trim().max(1000).nullable().optional(),
    imoveis: z.array(LeadImovelInputSchema).optional(),
    campos: z.record(z.string(), z.unknown()).optional(),
  })
  .superRefine((dados, ctx) => {
    if (dados.imoveis) {
      validarImoveisUnicos(dados.imoveis, ctx);
    }
    validarTelefoneSeInformado(dados.telefone, ctx);
  })
  .transform((dados) => ({
    ...dados,
    ...(dados.telefone !== undefined
      ? { telefone: normalizarTelefoneOpcional(dados.telefone) }
      : {}),
    ...(dados.email !== undefined ? { email: dados.email ? dados.email.toLowerCase() : null } : {}),
  }));

export type CorrigirLeadInput = z.infer<typeof CorrigirLeadSchema>;

export const PromoverLeadSchema = z
  .object({
    versao: z.number().int().positive("Versão inválida").optional(),
    nome: z.string().trim().min(1, "Nome é obrigatório").max(180).optional(),
    telefone: z.string().trim().nullable().optional(),
    email: z.string().trim().email("E-mail inválido").nullable().optional(),
    portal_origem_id: z.number().int().positive("Portal inválido").nullable().optional(),
    corretor_id: z.number().int().positive("Corretor inválido").nullable().optional(),
    imoveis: z.array(LeadImovelInputSchema).optional(),
  })
  .superRefine((dados, ctx) => {
    if (dados.imoveis) {
      validarImoveisUnicos(dados.imoveis, ctx);
    }
    validarTelefoneSeInformado(dados.telefone, ctx);
  })
  .transform((dados) => ({
    ...dados,
    ...(dados.telefone !== undefined
      ? { telefone: normalizarTelefoneOpcional(dados.telefone) }
      : {}),
    ...(dados.email !== undefined ? { email: dados.email ? dados.email.toLowerCase() : null } : {}),
  }));

export type PromoverLeadInput = z.infer<typeof PromoverLeadSchema>;

export const QueryWhatsappLeadSchema = z.object({
  texto: z.string().trim().max(2000).optional(),
  ddd: z
    .string()
    .trim()
    .regex(/^\d{2}$/, "DDD deve ter 2 dígitos")
    .optional(),
  ddi: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, "DDI inválido")
    .optional(),
});

export type QueryWhatsappLeadInput = z.infer<typeof QueryWhatsappLeadSchema>;

export const RegistrarWhatsappLeadSchema = z.object({
  resultado: z.string().trim().min(1).max(1000).optional(),
  realizada_em: z.string().datetime({ message: "Data/hora inválida (use ISO 8601)" }).optional(),
});

export type RegistrarWhatsappLeadInput = z.infer<typeof RegistrarWhatsappLeadSchema>;

export const AtualizarModeloMensagemSchema = z
  .object({
    texto: z
      .string()
      .trim()
      .min(3, "Texto do modelo deve ter ao menos 3 caracteres")
      .max(4000)
      .optional(),
    restaurar_original: z.boolean().optional(),
  })
  .superRefine((dados, ctx) => {
    if (!dados.restaurar_original && !dados.texto) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["texto"],
        message: "Informe o texto do modelo ou restaurar_original = true",
      });
    }
  });

export type AtualizarModeloMensagemInput = z.infer<typeof AtualizarModeloMensagemSchema>;

export const FiltroLeadsSchema = z.object({
  q: z.string().trim().max(120).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
  ordem: z
    .enum(["id:desc", "id:asc", "nome:asc", "nome:desc", "criado_em:desc", "criado_em:asc"])
    .optional(),
  lixeira: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .default(false),
  tipo_registro: z.enum(TIPOS_REGISTRO_LEAD).optional(),
  etapa: z.enum(ETAPAS_FUNIL).optional(),
  corretor_id: z.coerce.number().int().positive().optional(),
  status_sla: z.enum(STATUS_SLA_LEAD).optional(),
  portal_origem_id: z.coerce.number().int().positive().optional(),
});

export type FiltroLeadsInput = z.infer<typeof FiltroLeadsSchema>;

export const ETAPAS_REATIVACAO_FUNIL = ["novo", "contato", "visita"] as const;
export type EtapaReativacaoFunil = (typeof ETAPAS_REATIVACAO_FUNIL)[number];

export const AlterarEtapaLeadSchema = z.object({
  para: z.enum(ETAPAS_FUNIL, { error: "Etapa de funil inválida" }),
  versao: z.number().int().positive("Versão obrigatória"),
  motivo: z.enum(MOTIVOS_PERDA_LEAD).optional(),
  detalhe: z.string().trim().max(500).optional(),
});

export type AlterarEtapaLeadInput = z.infer<typeof AlterarEtapaLeadSchema>;

export const PerderLeadSchema = z.object({
  versao: z.number().int().positive("Versão inválida").optional(),
  motivo: z.enum(MOTIVOS_PERDA_LEAD, { error: "Motivo de perda inválido" }),
  detalhe: z.string().trim().min(3, "Detalhe da perda deve ter ao menos 3 caracteres").max(500),
});

export type PerderLeadInput = z.infer<typeof PerderLeadSchema>;

export const ReativarLeadSchema = z.object({
  versao: z.number().int().positive("Versão inválida").optional(),
  para: z
    .enum(ETAPAS_REATIVACAO_FUNIL, {
      error: "Reativação permitida apenas para novo, contato ou visita",
    })
    .default("novo"),
});

export type ReativarLeadInput = z.infer<typeof ReativarLeadSchema>;

export const CANAIS_INTERACAO_LEAD = [
  "telefone",
  "whatsapp",
  "email",
  "presencial",
  "portal",
] as const;
export type CanalInteracaoLead = (typeof CANAIS_INTERACAO_LEAD)[number];

export const DIRECOES_INTERACAO_LEAD = ["recebida", "realizada"] as const;
export type DirecaoInteracaoLead = (typeof DIRECOES_INTERACAO_LEAD)[number];

export const TIPOS_FOLLOWUP_LEAD = [
  "ligacao",
  "telefone",
  "whatsapp",
  "email",
  "visita",
  "retorno",
  "outro",
] as const;
export type TipoFollowUpLead = (typeof TIPOS_FOLLOWUP_LEAD)[number];

export const STATUS_FOLLOWUP_LEAD = ["pendente", "concluido", "cancelado"] as const;
export type StatusFollowUpLead = (typeof STATUS_FOLLOWUP_LEAD)[number];

export const RegistrarInteracaoLeadSchema = z.object({
  canal: z.enum(CANAIS_INTERACAO_LEAD, { error: "Canal de interação inválido" }),
  direcao: z.enum(DIRECOES_INTERACAO_LEAD, { error: "Direção inválida" }),
  resultado: z.string().trim().min(1, "Resultado da interação é obrigatório").max(1000),
  realizada_em: z.string().datetime({ message: "Data/hora inválida (use ISO 8601)" }).optional(),
});

export type RegistrarInteracaoLeadInput = z.infer<typeof RegistrarInteracaoLeadSchema>;

export const CriarFollowUpLeadSchema = z.object({
  tipo: z.enum(TIPOS_FOLLOWUP_LEAD, { error: "Tipo de follow-up inválido" }),
  data_agendada: z.string().refine(ehDataIsoValida, "Data agendada inválida (use YYYY-MM-DD)"),
  observacao: z.string().trim().max(500).nullable().optional(),
});

export type CriarFollowUpLeadInput = z.infer<typeof CriarFollowUpLeadSchema>;

export const ReatribuirLeadSchema = z
  .object({
    corretorId: z.number().int().positive("Corretor inválido").optional(),
    corretor_id: z.number().int().positive("Corretor inválido").optional(),
    motivo: z.string().trim().min(3, "Motivo deve ter ao menos 3 caracteres").max(500),
    versao: z.number().int().positive("Versão inválida").optional(),
  })
  .superRefine((dados, ctx) => {
    if (!dados.corretorId && !dados.corretor_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["corretorId"],
        message: "Corretor de destino é obrigatório",
      });
    }
  })
  .transform((dados) => ({
    corretorId: (dados.corretorId ?? dados.corretor_id) as number,
    motivo: dados.motivo,
    ...(dados.versao !== undefined ? { versao: dados.versao } : {}),
  }));

export type ReatribuirLeadInput = z.infer<typeof ReatribuirLeadSchema>;
