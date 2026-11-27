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
  contrato_id: z.number().int().positive().nullable().optional(),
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
  contrato_id: z.number().int().positive().nullable().optional(),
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

export const ListarCardsPrazosQuerySchema = z.object({
  inicio: z.string().refine(ehDataIsoValida, "Data inicial inválida (YYYY-MM-DD)"),
  fim: z.string().refine(ehDataIsoValida, "Data final inválida (YYYY-MM-DD)"),
});

export type ListarCardsPrazosQueryInput = z.infer<typeof ListarCardsPrazosQuerySchema>;

export const VISIBILIDADES_AGENDA = ["privado", "publico", "perfis", "pessoas"] as const;
export type VisibilidadeAgenda = (typeof VISIBILIDADES_AGENDA)[number];

export const REGRAS_RECORRENCIA_AGENDA = ["semanal", "mensal", "a_cada_n_meses"] as const;
export type RegraRecorrenciaAgenda = (typeof REGRAS_RECORRENCIA_AGENDA)[number];

export const ESCOPOS_AGENDA = ["so_esta", "esta_e_seguintes"] as const;
export type EscopoAgenda = (typeof ESCOPOS_AGENDA)[number];

const DataHoraIsoSchema = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), "Data/hora ISO inválida");

export const ListarAgendaEventosQuerySchema = z.object({
  inicio: DataHoraIsoSchema.optional(),
  fim: DataHoraIsoSchema.optional(),
});

export type ListarAgendaEventosQueryInput = z.infer<typeof ListarAgendaEventosQuerySchema>;

export const CriarAgendaEventoSchema = z
  .object({
    titulo: z.string().trim().min(1, "Título obrigatório").max(200),
    descricao: z.string().trim().max(3000).nullable().optional(),
    inicio: DataHoraIsoSchema,
    fim: DataHoraIsoSchema,
    dia_inteiro: z.boolean().default(false),
    visibilidade: z.enum(VISIBILIDADES_AGENDA).default("privado"),
    visivel_perfis: z.array(z.string().trim().min(1)).max(10).default([]),
    participante_ids: z.array(z.number().int().positive()).max(50).default([]),
    usuario_id: z.number().int().positive().optional(),
    imovel_id: z.number().int().positive().nullable().optional(),
    lead_id: z.number().int().positive().nullable().optional(),
    regra_recorrencia: z.enum(REGRAS_RECORRENCIA_AGENDA).nullable().optional(),
    recorrencia_n: z.number().int().min(1).max(24).nullable().optional(),
    ocorrencias: z.number().int().min(1).max(60).default(12),
  })
  .superRefine((dados, ctx) => {
    if (Date.parse(dados.fim) <= Date.parse(dados.inicio)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fim"],
        message: "Fim do evento deve ser posterior ao início",
      });
    }
    if (dados.regra_recorrencia === "a_cada_n_meses" && !dados.recorrencia_n) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["recorrencia_n"],
        message: "Informe N meses para recorrência periódica",
      });
    }
  });

export type CriarAgendaEventoInput = z.infer<typeof CriarAgendaEventoSchema>;

export const AtualizarAgendaEventoSchema = z
  .object({
    titulo: z.string().trim().min(1).max(200).optional(),
    descricao: z.string().trim().max(3000).nullable().optional(),
    inicio: DataHoraIsoSchema.optional(),
    fim: DataHoraIsoSchema.optional(),
    dia_inteiro: z.boolean().optional(),
    visibilidade: z.enum(VISIBILIDADES_AGENDA).optional(),
    visivel_perfis: z.array(z.string().trim().min(1)).max(10).optional(),
    participante_ids: z.array(z.number().int().positive()).max(50).optional(),
    escopo: z.enum(ESCOPOS_AGENDA).default("so_esta"),
  })
  .superRefine((dados, ctx) => {
    if (dados.inicio && dados.fim && Date.parse(dados.fim) <= Date.parse(dados.inicio)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fim"],
        message: "Fim do evento deve ser posterior ao início",
      });
    }
  });

export type AtualizarAgendaEventoInput = z.infer<typeof AtualizarAgendaEventoSchema>;

export const EscopoAgendaQuerySchema = z.object({
  escopo: z.enum(ESCOPOS_AGENDA).default("so_esta"),
});

export type EscopoAgendaQueryInput = z.infer<typeof EscopoAgendaQuerySchema>;

export const CriarObservacaoProdutividadeSchema = z.object({
  texto: z
    .string()
    .trim()
    .min(1, "Texto da observação é obrigatório")
    .max(2000, "Observação deve ter no máximo 2000 caracteres"),
});

export type CriarObservacaoProdutividadeInput = z.infer<typeof CriarObservacaoProdutividadeSchema>;

export const ESTADOS_NOTA = ["ativa", "arquivada", "lixeira"] as const;
export type EstadoNota = (typeof ESTADOS_NOTA)[number];

export interface TiptapBlocoJson {
  type: string;
  attrs?: Record<string, unknown> | undefined;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> | undefined }> | undefined;
  text?: string | undefined;
  content?: TiptapBlocoJson[] | undefined;
}

const TiptapMarkSchema = z.object({
  type: z.string().trim().min(1).max(60),
  attrs: z.record(z.string(), z.unknown()).optional(),
});

const TIPOS_BLOCOS_TIPTAP = new Set([
  "doc",
  "paragraph",
  "heading",
  "text",
  "bulletList",
  "orderedList",
  "listItem",
  "taskList",
  "taskItem",
  "blockquote",
  "codeBlock",
  "horizontalRule",
  "hardBreak",
  "table",
  "tableRow",
  "tableCell",
  "tableHeader",
]);

export const TiptapNodeSchema: z.ZodType<TiptapBlocoJson> = z.lazy(() =>
  z.object({
    type: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .refine((t) => TIPOS_BLOCOS_TIPTAP.has(t), "Tipo de bloco Tiptap inválido"),
    attrs: z.record(z.string(), z.unknown()).optional(),
    marks: z.array(TiptapMarkSchema).optional(),
    text: z.string().max(100_000).optional(),
    content: z.array(TiptapNodeSchema).optional(),
  }),
);

export const TiptapDocSchema = z.object({
  type: z.literal("doc", { error: "Conteúdo deve possuir raiz type='doc'" }),
  content: z.array(TiptapNodeSchema).default([]),
});

export type TiptapDocInput = z.infer<typeof TiptapDocSchema>;

export const CriarNotaSchema = z.object({
  parent_id: z.number().int().positive().nullable().optional(),
  titulo: z.string().trim().min(1, "Título da nota é obrigatório").max(240),
  conteudo: TiptapDocSchema.default({ type: "doc", content: [] }),
  favorita: z.boolean().default(false),
  imovel_id: z.number().int().positive().nullable().optional(),
  lead_id: z.number().int().positive().nullable().optional(),
  pessoa_id: z.number().int().positive().nullable().optional(),
});

export type CriarNotaInput = z.infer<typeof CriarNotaSchema>;

export const AtualizarNotaSchema = z.object({
  versao: z.number().int().positive("Versão obrigatória"),
  titulo: z.string().trim().min(1).max(240).optional(),
  conteudo: TiptapDocSchema.optional(),
  imovel_id: z.number().int().positive().nullable().optional(),
  lead_id: z.number().int().positive().nullable().optional(),
  pessoa_id: z.number().int().positive().nullable().optional(),
});

export type AtualizarNotaInput = z.infer<typeof AtualizarNotaSchema>;

export const MoverNotaSchema = z.object({
  parentId: z.number().int().positive().nullable(),
  posicao: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]).optional(),
});

export type MoverNotaInput = z.infer<typeof MoverNotaSchema>;

export const FavoritarNotaSchema = z.object({
  favorita: z.boolean().optional(),
});

export type FavoritarNotaInput = z.infer<typeof FavoritarNotaSchema>;

export const FiltroNotasSchema = z.object({
  q: z.string().trim().max(120).optional(),
  estado: z.enum(ESTADOS_NOTA).optional(),
  favorita: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  imovel_id: z.coerce.number().int().positive().optional(),
  lead_id: z.coerce.number().int().positive().optional(),
  pessoa_id: z.coerce.number().int().positive().optional(),
  parentId: z.coerce.number().int().positive().optional(),
});

export type FiltroNotasInput = z.infer<typeof FiltroNotasSchema>;

export const TIPOS_COLUNA_TABELA_LIVRE = [
  "texto",
  "inteiro",
  "dinheiro",
  "booleano",
  "data",
  "selecao",
] as const;
export type TipoColunaTabelaLivre = (typeof TIPOS_COLUNA_TABELA_LIVRE)[number];

export const ColunaTabelaLivreSchema = z
  .object({
    id: z.string().trim().min(1, "ID da coluna obrigatório").max(80),
    nome: z.string().trim().min(1, "Nome da coluna obrigatório").max(120),
    tipo: z.enum(TIPOS_COLUNA_TABELA_LIVRE, { error: "Tipo de coluna inválido" }),
    opcoes: z.array(z.string().trim().min(1)).max(100).default([]),
    ativa: z.boolean().default(true),
  })
  .superRefine((col, ctx) => {
    if (col.tipo === "selecao" && col.opcoes.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["opcoes"],
        message: "Coluna do tipo seleção exige ao menos uma opção",
      });
    }
  });

export type ColunaTabelaLivreInput = z.infer<typeof ColunaTabelaLivreSchema>;

export const CriarTabelaLivreSchema = z.object({
  nome: z.string().trim().min(1, "Nome da tabela é obrigatório").max(160),
  esquema: z.array(ColunaTabelaLivreSchema).max(60).default([]),
  imovel_id: z.number().int().positive().nullable().optional(),
});

export type CriarTabelaLivreInput = z.infer<typeof CriarTabelaLivreSchema>;

export const AtualizarTabelaLivreSchema = z.object({
  nome: z.string().trim().min(1).max(160).optional(),
  imovel_id: z.number().int().positive().nullable().optional(),
});

export type AtualizarTabelaLivreInput = z.infer<typeof AtualizarTabelaLivreSchema>;

export const AtualizarEsquemaTabelaLivreSchema = z
  .object({
    esquema: z.array(ColunaTabelaLivreSchema).max(60).optional(),
    colunas: z.array(ColunaTabelaLivreSchema).max(60).optional(),
    purgar_removidas: z.boolean().default(false),
  })
  .superRefine((dados, ctx) => {
    if (!dados.esquema && !dados.colunas) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["esquema"],
        message: "Informe o esquema atualizado da tabela",
      });
    }
  })
  .transform((dados) => ({
    esquema: (dados.esquema ?? dados.colunas) as ColunaTabelaLivreInput[],
    purgar_removidas: dados.purgar_removidas,
  }));

export type AtualizarEsquemaTabelaLivreInput = z.infer<typeof AtualizarEsquemaTabelaLivreSchema>;

export const CriarLinhaTabelaLivreSchema = z.object({
  dados: z.record(z.string(), z.unknown()),
});

export type CriarLinhaTabelaLivreInput = z.infer<typeof CriarLinhaTabelaLivreSchema>;

export const AtualizarLinhaTabelaLivreSchema = z.object({
  versao: z.number().int().positive("Versão obrigatória"),
  dados: z.record(z.string(), z.unknown()),
});

export type AtualizarLinhaTabelaLivreInput = z.infer<typeof AtualizarLinhaTabelaLivreSchema>;

export const ImportarTabelaLivreCsvSchema = z.object({
  conteudo_csv: z.string().min(1, "CSV obrigatório").max(2_000_000),
  separador: z.enum([";", ","]).optional(),
});

export type ImportarTabelaLivreCsvInput = z.infer<typeof ImportarTabelaLivreCsvSchema>;

export const PERIODOS_INDICADORES = ["7d", "30d", "mes", "12m", "personalizado"] as const;
export type PeriodoIndicador = (typeof PERIODOS_INDICADORES)[number];

export const IndicadoresQuerySchema = z
  .object({
    periodo: z.enum(PERIODOS_INDICADORES, { error: "Período inválido" }).default("mes"),
    inicio: z.string().refine(ehDataIsoValida, "Data inicial inválida (YYYY-MM-DD)").optional(),
    fim: z.string().refine(ehDataIsoValida, "Data final inválida (YYYY-MM-DD)").optional(),
    comparar: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .default(false),
  })
  .superRefine((dados, ctx) => {
    if (dados.periodo === "personalizado") {
      if (!dados.inicio || !dados.fim) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["inicio"],
          message: "Período personalizado exige início e fim",
        });
        return;
      }
      if (dados.fim < dados.inicio) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["fim"],
          message: "Data final não pode ser anterior à inicial",
        });
        return;
      }
      const [anoIni = 0, mesIni = 1] = dados.inicio.split("-").map((v) => Number.parseInt(v, 10));
      const [anoFim = 0, mesFim = 1] = dados.fim.split("-").map((v) => Number.parseInt(v, 10));
      const totalMeses = (anoFim - anoIni) * 12 + (mesFim - mesIni) + 1;
      if (totalMeses > 48) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["fim"],
          message: "Intervalo personalizado não pode exceder 48 meses",
        });
      }
    }
  });

export type IndicadoresQueryInput = z.infer<typeof IndicadoresQuerySchema>;
