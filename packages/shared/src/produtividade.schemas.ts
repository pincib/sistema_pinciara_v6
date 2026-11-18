import { z } from "zod";
import { ehDataIsoValida } from "./datas.js";

export const TIPOS_QUADRO_KANBAN = ["tarefas", "funil_interno", "geral"] as const;
export type TipoQuadroKanban = (typeof TIPOS_QUADRO_KANBAN)[number];

export const REGRAS_COLUNA_KANBAN = ["motivo_obrigatorio"] as const;
export type RegraColunaKanban = (typeof REGRAS_COLUNA_KANBAN)[number];

export const PRIORIDADES_CARD_KANBAN = ["baixa", "media", "alta", "urgente"] as const;
export type PrioridadeCardKanban = (typeof PRIORIDADES_CARD_KANBAN)[number];

export const CriarQuadroKanbanSchema = z.object({
  nome: z.string().trim().min(1, "Nome do quadro é obrigatório").max(160),
  tipo: z.enum(TIPOS_QUADRO_KANBAN, { error: "Tipo de quadro inválido" }).default("tarefas"),
  imovel_id: z.number().int().positive("Imóvel inválido").nullable().optional(),
});

export type CriarQuadroKanbanInput = z.infer<typeof CriarQuadroKanbanSchema>;

export const AtualizarQuadroKanbanSchema = z.object({
  nome: z.string().trim().min(1).max(160).optional(),
  tipo: z.enum(TIPOS_QUADRO_KANBAN).optional(),
  imovel_id: z.number().int().positive().nullable().optional(),
});

export type AtualizarQuadroKanbanInput = z.infer<typeof AtualizarQuadroKanbanSchema>;

export const CriarColunaKanbanSchema = z.object({
  nome: z.string().trim().min(1, "Nome da coluna é obrigatório").max(120),
  regra: z.enum(REGRAS_COLUNA_KANBAN).nullable().optional(),
});

export type CriarColunaKanbanInput = z.infer<typeof CriarColunaKanbanSchema>;

export const AtualizarColunaKanbanSchema = z.object({
  nome: z.string().trim().min(1).max(120).optional(),
  regra: z.enum(REGRAS_COLUNA_KANBAN).nullable().optional(),
});

export type AtualizarColunaKanbanInput = z.infer<typeof AtualizarColunaKanbanSchema>;

export const CriarCardKanbanSchema = z.object({
  coluna_id: z.number().int().positive("Coluna é obrigatória"),
  titulo: z.string().trim().min(1, "Título é obrigatório").max(240),
  descricao: z.string().trim().max(4000).nullable().optional(),
  responsavel_id: z.number().int().positive().nullable().optional(),
  prazo: z
    .string()
    .refine(ehDataIsoValida, "Prazo inválido (use YYYY-MM-DD)")
    .nullable()
    .optional(),
  prioridade: z.enum(PRIORIDADES_CARD_KANBAN).default("media"),
  imovel_id: z.number().int().positive().nullable().optional(),
  lead_id: z.number().int().positive().nullable().optional(),
  campos: z.record(z.string(), z.unknown()).default({}),
});

export type CriarCardKanbanInput = z.infer<typeof CriarCardKanbanSchema>;

export const AtualizarCardKanbanSchema = z.object({
  versao: z.number().int().positive("Versão obrigatória"),
  titulo: z.string().trim().min(1).max(240).optional(),
  descricao: z.string().trim().max(4000).nullable().optional(),
  responsavel_id: z.number().int().positive().nullable().optional(),
  prazo: z.string().refine(ehDataIsoValida).nullable().optional(),
  prioridade: z.enum(PRIORIDADES_CARD_KANBAN).optional(),
  imovel_id: z.number().int().positive().nullable().optional(),
  lead_id: z.number().int().positive().nullable().optional(),
  campos: z.record(z.string(), z.unknown()).optional(),
});

export type AtualizarCardKanbanInput = z.infer<typeof AtualizarCardKanbanSchema>;

export const MoverCardKanbanSchema = z.object({
  colunaId: z.number().int().positive("Coluna de destino é obrigatória"),
  anteriorId: z.number().int().positive().nullable().optional(),
  proximoId: z.number().int().positive().nullable().optional(),
  versao: z.number().int().positive("Versão obrigatória"),
  motivo: z.string().trim().max(1000).optional(),
});

export type MoverCardKanbanInput = z.infer<typeof MoverCardKanbanSchema>;

export const CriarChecklistKanbanSchema = z.object({
  texto: z.string().trim().min(1, "Texto do item é obrigatório").max(400),
});

export type CriarChecklistKanbanInput = z.infer<typeof CriarChecklistKanbanSchema>;

export const AtualizarChecklistKanbanSchema = z.object({
  texto: z.string().trim().min(1).max(400).optional(),
  feito: z.boolean().optional(),
});

export type AtualizarChecklistKanbanInput = z.infer<typeof AtualizarChecklistKanbanSchema>;
