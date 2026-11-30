import { z } from "zod";
import { ehDataIsoValida } from "./datas.js";

export const MATERIAIS_PLACA = ["lona", "adesivo"] as const;
export type MaterialPlaca = (typeof MATERIAIS_PLACA)[number];

export const PRETENSOES_PLACA = ["compre", "alugue", "ambos"] as const;
export type PretensaoPlaca = (typeof PRETENSOES_PLACA)[number];

export const ESTADOS_PLACA = ["estoque", "a_fazer", "utilizada", "manutencao"] as const;
export type EstadoPlaca = (typeof ESTADOS_PLACA)[number];

const DataIsoOpcionalSchema = z
  .string()
  .refine(ehDataIsoValida, "Data inválida (use YYYY-MM-DD)")
  .nullable()
  .optional();

export const CriarPlacaSchema = z
  .object({
    altura_cm: z.number().int().positive("Altura deve ser inteiro positivo").max(2000),
    comprimento_cm: z.number().int().positive("Comprimento deve ser inteiro positivo").max(2000),
    material: z.enum(MATERIAIS_PLACA, { error: "Material inválido" }),
    pretensao: z.enum(PRETENSOES_PLACA, { error: "Pretensão inválida" }),
    estado_inicial: z.enum(ESTADOS_PLACA).default("estoque"),
    imovel_id: z.number().int().positive("Imóvel inválido").nullable().optional(),
    observacoes: z.string().trim().max(2000).nullable().optional(),
  })
  .superRefine((dados, ctx) => {
    if (dados.estado_inicial === "utilizada" && !dados.imovel_id) {
      ctx.addIssue({
        code: "custom",
        path: ["imovel_id"],
        message: "Criar placa utilizada exige informar o imóvel",
      });
    }
    if (dados.estado_inicial !== "utilizada" && dados.imovel_id) {
      ctx.addIssue({
        code: "custom",
        path: ["imovel_id"],
        message: "Somente placa utilizada pode ter imóvel vinculado",
      });
    }
  });

export type CriarPlacaInput = z.infer<typeof CriarPlacaSchema>;

export const AtualizarPlacaSchema = z.object({
  versao: z.number().int().positive("Versão obrigatória para atualizar"),
  altura_cm: z.number().int().positive().max(2000).optional(),
  comprimento_cm: z.number().int().positive().max(2000).optional(),
  material: z.enum(MATERIAIS_PLACA).optional(),
  pretensao: z.enum(PRETENSOES_PLACA).optional(),
  data_instalacao: DataIsoOpcionalSchema,
  data_expiracao: DataIsoOpcionalSchema,
  data_remocao: DataIsoOpcionalSchema,
  responsavel_id: z.number().int().positive().nullable().optional(),
  foto_anexo_id: z.number().int().positive().nullable().optional(),
  observacoes: z.string().trim().max(2000).nullable().optional(),
});

export type AtualizarPlacaInput = z.infer<typeof AtualizarPlacaSchema>;

export const MoverPlacaSchema = z
  .object({
    paraEstado: z.enum(ESTADOS_PLACA, { error: "Estado de destino inválido" }),
    imovelId: z.number().int().positive("Imóvel inválido").nullable().optional(),
    versao: z.number().int().positive("Versão obrigatória para mover placa"),
    data_instalacao: DataIsoOpcionalSchema,
    data_expiracao: DataIsoOpcionalSchema,
    data_remocao: DataIsoOpcionalSchema,
    responsavel_id: z.number().int().positive().nullable().optional(),
    observacao: z.string().trim().max(500).nullable().optional(),
  })
  .superRefine((dados, ctx) => {
    if (dados.paraEstado === "utilizada" && !dados.imovelId) {
      ctx.addIssue({
        code: "custom",
        path: ["imovelId"],
        message: "Mover para utilizada exige informar o imóvel",
      });
    }
    if (dados.paraEstado !== "utilizada" && dados.imovelId) {
      ctx.addIssue({
        code: "custom",
        path: ["imovelId"],
        message: "Somente placa utilizada pode ter imóvel vinculado",
      });
    }
  });

export type MoverPlacaInput = z.infer<typeof MoverPlacaSchema>;

export const ItemMinimoPlacaSchema = z.object({
  material: z.enum(MATERIAIS_PLACA, { error: "Material inválido" }),
  altura_cm: z.number().int().positive("Altura inválida").max(2000),
  comprimento_cm: z.number().int().positive("Comprimento inválido").max(2000),
  pretensao: z.enum(PRETENSOES_PLACA, { error: "Pretensão inválida" }).default("ambos"),
  quantidade_minima: z.number().int().min(0, "Quantidade mínima não pode ser negativa").max(5000),
});

export const ChaveMinimoPlacaSchema = ItemMinimoPlacaSchema.omit({ quantidade_minima: true });
export type ChaveMinimoPlacaInput = z.infer<typeof ChaveMinimoPlacaSchema>;

export const SalvarMinimosPlacasSchema = z.object({
  itens: z.array(ItemMinimoPlacaSchema).min(1, "Informe ao menos uma configuração de mínimo"),
});

export type ItemMinimoPlacaInput = z.infer<typeof ItemMinimoPlacaSchema>;
export type SalvarMinimosPlacasInput = z.infer<typeof SalvarMinimosPlacasSchema>;

export const FiltroPlacasSchema = z.object({
  q: z.string().trim().max(120).optional(),
  estado: z.enum(ESTADOS_PLACA).optional(),
  material: z.enum(MATERIAIS_PLACA).optional(),
  lixeira: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .default(false),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
});

export type FiltroPlacasInput = z.infer<typeof FiltroPlacasSchema>;
