import { z } from "zod";
import { somenteDigitos } from "./mascaramento.js";
import { CriarPessoaSchema } from "./pessoas.schemas.js";

export const TIPOS_IMOVEL = [
  "loja",
  "andar_corporativo",
  "terreno",
  "casa",
  "apartamento",
  "flat",
  "cobertura",
  "galpao",
  "sala",
  "chacara",
  "predio",
  "ilha",
] as const;

export type TipoImovel = (typeof TIPOS_IMOVEL)[number];

// Oportunidade imóvel → leads vale para qualquer tipo, desde que o cadastro esteja completo.
export function imovelAptoOportunidade(i: { pendente: boolean }): boolean {
  return !i.pendente;
}

export const PREFIXO_POR_TIPO_IMOVEL: Record<TipoImovel, string> = {
  loja: "LO",
  andar_corporativo: "AC",
  terreno: "TE",
  casa: "CA",
  apartamento: "AP",
  flat: "FL",
  cobertura: "CO",
  galpao: "GA",
  sala: "SA",
  chacara: "CH",
  predio: "PR",
  ilha: "IL",
};

export const PRETENSOES_IMOVEL = ["venda", "locacao", "ambos"] as const;
export type PretensaoImovel = (typeof PRETENSOES_IMOVEL)[number];

export const FINALIDADES_IMOVEL = ["comercial", "residencial", "ambos"] as const;
export type FinalidadeImovel = (typeof FINALIDADES_IMOVEL)[number];

export const CriarEdificioSchema = z.object({
  nome: z.string().trim().min(2, "Nome do edifício obrigatório").max(160),
  endereco: z.string().trim().min(3, "Endereço do edifício obrigatório").max(300),
  administradora: z.string().trim().max(160).nullable().optional(),
  observacoes: z.string().trim().max(2000).nullable().optional(),
});

export type CriarEdificioInput = z.infer<typeof CriarEdificioSchema>;

export const AtualizarEdificioSchema = z.object({
  versao: z.number().int().positive("Versão obrigatória para atualizar"),
  nome: z.string().trim().min(2).max(160).optional(),
  endereco: z.string().trim().min(3).max(300).optional(),
  administradora: z.string().trim().max(160).nullable().optional(),
  observacoes: z.string().trim().max(2000).nullable().optional(),
});

export type AtualizarEdificioInput = z.infer<typeof AtualizarEdificioSchema>;

export const FiltroEdificiosSchema = z.object({
  q: z.string().trim().max(120).optional(),
  lixeira: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .default(false),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
});

export type FiltroEdificiosInput = z.infer<typeof FiltroEdificiosSchema>;

export const DetalhesImovelSchema = z.object({
  metragem_m2: z
    .number()
    .nonnegative("Metragem não pode ser negativa")
    .max(1_000_000)
    .nullable()
    .optional(),
  salas: z.number().int().min(0).nullable().optional(),
  quartos: z.number().int().min(0).nullable().optional(),
  banheiros: z.number().int().min(0).nullable().optional(),
  lavabos: z.number().int().min(0).nullable().optional(),
  vagas_cobertas: z.number().int().min(0).default(0),
  vagas_descobertas: z.number().int().min(0).default(0),
  infraestrutura: z.record(z.string(), z.boolean()).default({}),
  servicos: z.record(z.string(), z.boolean()).default({}),
  lazer: z.record(z.string(), z.boolean()).default({}),
  social: z.record(z.string(), z.boolean()).default({}),
  intima: z.record(z.string(), z.boolean()).default({}),
  caracteristicas: z.record(z.string(), z.string().trim().max(2000)).default({}),
});

export type DetalhesImovelInput = z.infer<typeof DetalhesImovelSchema>;

export const CotaProprietarioInputSchema = z.object({
  pessoa_id: z.number().int().positive("Proprietário inválido"),
  cota_pb: z
    .number()
    .int("Cota deve ser inteiro em pontos-base")
    .min(1, "Cota deve ser maior que zero")
    .max(10000, "Cota máxima é 10000 pontos-base (100%)"),
});

export const CotaProprietarioInlineInputSchema = z.object({
  nova_pessoa: CriarPessoaSchema,
  cota_pb: z
    .number()
    .int("Cota deve ser inteiro em pontos-base")
    .min(1, "Cota deve ser maior que zero")
    .max(10000, "Cota máxima é 10000 pontos-base (100%)"),
});

export const ItemProprietarioImovelSchema = z.union([
  CotaProprietarioInputSchema,
  CotaProprietarioInlineInputSchema,
]);

export const DefinirProprietariosImovelSchema = z.object({
  proprietarios: z
    .array(CotaProprietarioInputSchema)
    .min(1, "Imóvel deve ter ao menos um proprietário")
    .refine(
      (lista) => new Set(lista.map((i) => i.pessoa_id)).size === lista.length,
      "Não repita o mesmo proprietário no imóvel",
    ),
});

export type CotaProprietarioInput = z.infer<typeof CotaProprietarioInputSchema>;
export type CotaProprietarioInlineInput = z.infer<typeof CotaProprietarioInlineInputSchema>;
export type ItemProprietarioImovelInput = z.infer<typeof ItemProprietarioImovelSchema>;
export type DefinirProprietariosImovelInput = z.infer<typeof DefinirProprietariosImovelSchema>;

const CepSchema = z
  .string({ error: "CEP obrigatório" })
  .trim()
  .transform((v) => somenteDigitos(v))
  .refine((v) => /^\d{8}$/.test(v), "CEP deve conter 8 dígitos");

const EstadoUfSchema = z
  .string({ error: "Estado obrigatório" })
  .trim()
  .regex(/^[A-Za-z]{2}$/, "Estado deve conter 2 letras (UF)")
  .transform((v) => v.toUpperCase());

export const CriarImovelSchema = z
  .object({
    codigo: z.string().trim().min(2, "Código inválido").max(20, "Código muito longo").optional(),
    tipo_imovel: z.enum(TIPOS_IMOVEL, { error: "Tipo de imóvel inválido" }),
    edificio_id: z.number().int().positive().nullable().optional(),
    logradouro: z
      .string({ error: "Logradouro obrigatório" })
      .trim()
      .min(2, "Logradouro obrigatório")
      .max(200),
    numero: z.string({ error: "Número obrigatório" }).trim().min(1, "Número obrigatório").max(30),
    complemento: z.string().trim().max(100).nullable().optional(),
    bairro: z.string().trim().max(100).nullable().optional(),
    cidade: z.string({ error: "Cidade obrigatória" }).trim().min(2, "Cidade obrigatória").max(120),
    estado: EstadoUfSchema,
    cep: CepSchema,
    pretensao: z.enum(PRETENSOES_IMOVEL, { error: "Pretensão inválida" }),
    finalidade: z.enum(FINALIDADES_IMOVEL, { error: "Finalidade inválida" }),
    locado: z.boolean().default(false),
    local_chaves: z
      .string({ error: "Local das chaves obrigatório" })
      .trim()
      .min(1, "Local das chaves obrigatório")
      .max(180),
    iptu_inscricao: z.string().trim().max(80).nullable().optional(),
    funesbom_inscricao: z.string().trim().max(80).nullable().optional(),
    observacoes: z.string().trim().max(3000).nullable().optional(),
    descricao: z.string().trim().max(5000).nullable().optional(),
    condicoes_comerciais: z.string().trim().max(2000).nullable().optional(),
    pendente: z.boolean().default(false),
    campos: z.record(z.string(), z.unknown()).default({}),
    detalhes: DetalhesImovelSchema.optional(),
    tipos_piso_ids: z.array(z.number().int().positive()).default([]),
    proprietarios: z.array(ItemProprietarioImovelSchema).default([]),
  })
  .superRefine((dados, ctx) => {
    if (!dados.pendente && dados.proprietarios.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["proprietarios"],
        message: "Imóvel deve ter ao menos um proprietário",
      });
    }
  });

export type CriarImovelInput = z.infer<typeof CriarImovelSchema>;

export const AtualizarImovelSchema = z.object({
  versao: z.number().int().positive("Versão obrigatória para atualizar"),
  tipo_imovel: z.enum(TIPOS_IMOVEL).optional(),
  edificio_id: z.number().int().positive().nullable().optional(),
  logradouro: z.string().trim().min(2).max(200).optional(),
  numero: z.string().trim().min(1).max(30).optional(),
  complemento: z.string().trim().max(100).nullable().optional(),
  bairro: z.string().trim().max(100).nullable().optional(),
  cidade: z.string().trim().min(2).max(120).optional(),
  estado: EstadoUfSchema.optional(),
  cep: CepSchema.optional(),
  pretensao: z.enum(PRETENSOES_IMOVEL).optional(),
  finalidade: z.enum(FINALIDADES_IMOVEL).optional(),
  locado: z.boolean().optional(),
  local_chaves: z.string().trim().min(1).max(180).optional(),
  iptu_inscricao: z.string().trim().max(80).nullable().optional(),
  funesbom_inscricao: z.string().trim().max(80).nullable().optional(),
  observacoes: z.string().trim().max(3000).nullable().optional(),
  descricao: z.string().trim().max(5000).nullable().optional(),
  condicoes_comerciais: z.string().trim().max(2000).nullable().optional(),
  campos: z.record(z.string(), z.unknown()).optional(),
  detalhes: DetalhesImovelSchema.optional(),
  tipos_piso_ids: z.array(z.number().int().positive()).optional(),
});

export type AtualizarImovelInput = z.infer<typeof AtualizarImovelSchema>;

export const FiltroImoveisSchema = z.object({
  q: z.string().trim().max(120).optional(),
  tipo: z.enum(TIPOS_IMOVEL).optional(),
  cidade: z.string().trim().max(120).optional(),
  pretensao: z.enum(PRETENSOES_IMOVEL).optional(),
  locado: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  pendente: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  lixeira: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .default(false),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
});

export type FiltroImoveisInput = z.infer<typeof FiltroImoveisSchema>;
