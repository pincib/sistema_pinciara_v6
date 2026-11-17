import { z } from "zod";

export const LISTAS_SISTEMA = ["portais_origem", "tipos_piso", "tipos_imovel"] as const;
export type NomeListaSistema = (typeof LISTAS_SISTEMA)[number];

export const TIPOS_REGISTRO_CONFIG_CADASTRO = [
  "pessoa",
  "proprietario",
  "inquilino",
  "edificio",
  "imovel",
  "placa",
  "lead",
  "contrato",
  "despesa",
  "vistoria",
  "manutencao",
  "seguro",
  "tributo",
  "troca_titularidade",
] as const;

export type TipoRegistroConfigCadastro = (typeof TIPOS_REGISTRO_CONFIG_CADASTRO)[number];

export const NomeListaSistemaSchema = z.enum(LISTAS_SISTEMA, {
  error: "Lista do sistema inválida",
});

export const FiltroListaSistemaSchema = z.object({
  apenasAtivos: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

export type FiltroListaSistemaInput = z.infer<typeof FiltroListaSistemaSchema>;

export const CriarItemListaSchema = z.object({
  nome: z.string().trim().min(2, "Nome deve ter ao menos 2 caracteres").max(100),
  codigo: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_]{1,20}$/, "Código inválido")
    .optional(),
  ordem: z.number().int().min(0).max(9999).default(100),
});

export type CriarItemListaInput = z.infer<typeof CriarItemListaSchema>;

export const AtualizarItemListaSchema = z
  .object({
    nome: z.string().trim().min(2, "Nome deve ter ao menos 2 caracteres").max(100).optional(),
    ativo: z.boolean().optional(),
    ordem: z.number().int().min(0).max(9999).optional(),
  })
  .refine(
    (dados) => dados.nome !== undefined || dados.ativo !== undefined || dados.ordem !== undefined,
    { message: "Informe ao menos um campo para atualizar" },
  );

export type AtualizarItemListaInput = z.infer<typeof AtualizarItemListaSchema>;

export const FiltroConfiguracaoCadastrosSchema = z.object({
  tipo: z.enum(TIPOS_REGISTRO_CONFIG_CADASTRO).optional(),
});

export type FiltroConfiguracaoCadastrosInput = z.infer<typeof FiltroConfiguracaoCadastrosSchema>;

export const ItemAtualizacaoConfigCadastroSchema = z.object({
  tipo_registro: z.enum(TIPOS_REGISTRO_CONFIG_CADASTRO, {
    error: "Tipo de registro inválido",
  }),
  campo: z.string().trim().min(1, "Campo obrigatório").max(80),
  ativo: z.boolean(),
  obrigatorio: z.boolean(),
});

export const AtualizarConfiguracaoCadastrosSchema = z.object({
  itens: z
    .array(ItemAtualizacaoConfigCadastroSchema)
    .min(1, "Informe ao menos um campo de configuração"),
});

export type ItemAtualizacaoConfigCadastroInput = z.infer<
  typeof ItemAtualizacaoConfigCadastroSchema
>;
export type AtualizarConfiguracaoCadastrosInput = z.infer<
  typeof AtualizarConfiguracaoCadastrosSchema
>;
