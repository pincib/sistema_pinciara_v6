import { z } from "zod";
import { ehDataIsoValida } from "./datas.js";
import { normalizarTelefoneBr, validarCpfCnpjPorTipo } from "./documentos.js";

export const TIPOS_PESSOA = ["PF", "PJ"] as const;
export type TipoPessoa = (typeof TIPOS_PESSOA)[number];

export const PAPEIS_PESSOA = [
  "proprietario",
  "inquilino",
  "corretor",
  "fornecedor",
  "fiador",
  "prestador",
] as const;

export type PapelPessoa = (typeof PAPEIS_PESSOA)[number];

export const PREFIXO_POR_PAPEL: Record<PapelPessoa, string> = {
  proprietario: "PO",
  inquilino: "IQ",
  prestador: "PE",
  fiador: "FI",
  corretor: "CR",
  fornecedor: "FO",
};

export const DinheiroStringSchema = z
  .string()
  .regex(/^\d+$/, "Valor monetário deve ser string decimal de centavos não negativa");

export const EnderecoPessoaSchema = z.object({
  logradouro: z.string().trim().max(200).optional(),
  numero: z.string().trim().max(30).optional(),
  complemento: z.string().trim().max(100).optional(),
  bairro: z.string().trim().max(100).optional(),
  cidade: z.string().trim().max(100).optional(),
  estado: z.string().trim().max(2).optional(),
  cep: z.string().trim().max(12).optional(),
});

export const DadosProprietarioSchema = z.object({
  pix_chave: z.string().trim().max(140).nullable().optional(),
  banco: z.string().trim().max(80).nullable().optional(),
  agencia: z.string().trim().max(20).nullable().optional(),
  conta: z.string().trim().max(30).nullable().optional(),
  dia_repasse: z.number().int().min(1).max(31).nullable().optional(),
});

export const DadosInquilinoSchema = z.object({
  imovel_referencia_id: z
    .number({ error: "Imóvel de referência é obrigatório para inquilino" })
    .int()
    .positive("Imóvel de referência inválido"),
  portal_origem_id: z
    .number({ error: "Portal de origem é obrigatório para inquilino" })
    .int()
    .positive("Portal de origem inválido"),
  renda_centavos: DinheiroStringSchema.nullable().optional(),
  garantia_observacao: z.string().trim().max(500).nullable().optional(),
});

export const DadosCorretorSchema = z.object({
  creci: z.string().trim().max(40).nullable().optional(),
  usuario_id: z.number().int().positive("Usuário inválido").nullable().optional(),
});

export const DadosFornecedorSchema = z.object({
  ramo: z.string().trim().max(100).nullable().optional(),
});

export const DadosFiadorSchema = z.object({
  renda_centavos: DinheiroStringSchema.nullable().optional(),
  patrimonio_centavos: DinheiroStringSchema.nullable().optional(),
});

export const DadosPrestadorSchema = z.object({
  servico_prestado: z.string().trim().max(150).nullable().optional(),
  observacoes_internas: z.string().trim().max(500).nullable().optional(),
});

function tentarNormalizarDocumento(
  tipo: TipoPessoa,
  valor: string | null | undefined,
): string | null | undefined {
  if (valor === undefined || valor === null || valor.trim() === "") {
    return null;
  }
  return validarCpfCnpjPorTipo(tipo, valor);
}

function tentarNormalizarTelefone(valor: string | null | undefined): string | null {
  if (valor === undefined || valor === null || valor.trim() === "") {
    return null;
  }
  return normalizarTelefoneBr(valor);
}

export const CriarPessoaSchema = z
  .object({
    tipo_pessoa: z.enum(TIPOS_PESSOA, { error: "Tipo de pessoa inválido (use PF ou PJ)" }),
    nome: z.string().trim().min(2, "Nome deve ter ao menos 2 caracteres").max(180),
    cpf_cnpj: z.string().trim().nullable().optional(),
    telefone: z.string().trim().nullable().optional(),
    email: z.string().trim().email("E-mail inválido").nullable().optional(),
    emails_extras: z.array(z.string().trim().email("E-mail extra inválido")).default([]),
    nascimento: z
      .string()
      .refine(ehDataIsoValida, "Data de nascimento inválida (use YYYY-MM-DD)")
      .nullable()
      .optional(),
    rg: z.string().trim().max(40).nullable().optional(),
    profissao: z.string().trim().max(100).nullable().optional(),
    endereco: EnderecoPessoaSchema.nullable().optional(),
    observacoes: z.string().trim().max(2000).nullable().optional(),
    papel_principal: z.enum(PAPEIS_PESSOA, { error: "Papel principal inválido" }),
    papeis: z.array(z.enum(PAPEIS_PESSOA)).optional(),
    pendente: z.boolean().default(false),
    campos: z.record(z.string(), z.unknown()).default({}),
    dados_proprietario: DadosProprietarioSchema.optional(),
    dados_inquilino: DadosInquilinoSchema.optional(),
    dados_corretor: DadosCorretorSchema.optional(),
    dados_fornecedor: DadosFornecedorSchema.optional(),
    dados_fiador: DadosFiadorSchema.optional(),
    dados_prestador: DadosPrestadorSchema.optional(),
  })
  .superRefine((dados, ctx) => {
    const papeisSet = new Set<PapelPessoa>(dados.papeis ?? [dados.papel_principal]);
    papeisSet.add(dados.papel_principal);

    if (dados.cpf_cnpj && dados.cpf_cnpj.trim() !== "") {
      try {
        validarCpfCnpjPorTipo(dados.tipo_pessoa, dados.cpf_cnpj);
      } catch (err) {
        ctx.addIssue({
          code: "custom",
          path: ["cpf_cnpj"],
          message: err instanceof Error ? err.message : "Documento inválido",
        });
      }
    } else if (!dados.pendente) {
      ctx.addIssue({
        code: "custom",
        path: ["cpf_cnpj"],
        message: "CPF ou CNPJ é obrigatório",
      });
    }

    let temTelefone = false;
    if (dados.telefone && dados.telefone.trim() !== "") {
      try {
        normalizarTelefoneBr(dados.telefone);
        temTelefone = true;
      } catch (err) {
        ctx.addIssue({
          code: "custom",
          path: ["telefone"],
          message: err instanceof Error ? err.message : "Telefone inválido",
        });
      }
    }

    const temEmail = Boolean(dados.email && dados.email.trim() !== "");
    if (!dados.pendente && !temTelefone && !temEmail) {
      ctx.addIssue({
        code: "custom",
        path: ["telefone"],
        message: "Informe ao menos um contato válido (telefone ou e-mail)",
      });
    }

    if (papeisSet.has("inquilino") && !dados.dados_inquilino) {
      ctx.addIssue({
        code: "custom",
        path: ["dados_inquilino"],
        message: "Papel inquilino exige imóvel de referência e portal de origem",
      });
    }
  })
  .transform((dados) => {
    const papeis = [...new Set<PapelPessoa>([dados.papel_principal, ...(dados.papeis ?? [])])];
    return {
      ...dados,
      cpf_cnpj: tentarNormalizarDocumento(dados.tipo_pessoa, dados.cpf_cnpj) ?? null,
      telefone: tentarNormalizarTelefone(dados.telefone),
      email: dados.email ? dados.email.trim().toLowerCase() : null,
      emails_extras: dados.emails_extras.map((e) => e.trim().toLowerCase()),
      papeis,
    };
  });

export type CriarPessoaInput = z.infer<typeof CriarPessoaSchema>;

export const AtualizarPessoaSchema = z.object({
  versao: z.number().int().positive("Versão obrigatória para atualizar"),
  nome: z.string().trim().min(2).max(180).optional(),
  cpf_cnpj: z.string().trim().nullable().optional(),
  telefone: z.string().trim().nullable().optional(),
  email: z.string().trim().email("E-mail inválido").nullable().optional(),
  emails_extras: z.array(z.string().trim().email("E-mail extra inválido")).optional(),
  nascimento: z
    .string()
    .refine(ehDataIsoValida, "Data de nascimento inválida (use YYYY-MM-DD)")
    .nullable()
    .optional(),
  rg: z.string().trim().max(40).nullable().optional(),
  profissao: z.string().trim().max(100).nullable().optional(),
  endereco: EnderecoPessoaSchema.nullable().optional(),
  observacoes: z.string().trim().max(2000).nullable().optional(),
  campos: z.record(z.string(), z.unknown()).optional(),
  dados_proprietario: DadosProprietarioSchema.optional(),
  dados_inquilino: DadosInquilinoSchema.optional(),
  dados_corretor: DadosCorretorSchema.optional(),
  dados_fornecedor: DadosFornecedorSchema.optional(),
  dados_fiador: DadosFiadorSchema.optional(),
  dados_prestador: DadosPrestadorSchema.optional(),
});

export type AtualizarPessoaInput = z.infer<typeof AtualizarPessoaSchema>;

export const AdicionarPapelPessoaSchema = z
  .object({
    papel: z.enum(PAPEIS_PESSOA, { error: "Papel inválido" }),
    dados_proprietario: DadosProprietarioSchema.optional(),
    dados_inquilino: DadosInquilinoSchema.optional(),
    dados_corretor: DadosCorretorSchema.optional(),
    dados_fornecedor: DadosFornecedorSchema.optional(),
    dados_fiador: DadosFiadorSchema.optional(),
    dados_prestador: DadosPrestadorSchema.optional(),
  })
  .superRefine((dados, ctx) => {
    if (dados.papel === "inquilino" && !dados.dados_inquilino) {
      ctx.addIssue({
        code: "custom",
        path: ["dados_inquilino"],
        message: "Papel inquilino exige imóvel de referência e portal de origem",
      });
    }
  });

export type AdicionarPapelPessoaInput = z.infer<typeof AdicionarPapelPessoaSchema>;

export const CriarAvaliacaoPrestadorSchema = z.object({
  nota: z.number().int("Nota deve ser inteira").min(1, "Nota mínima é 1").max(5, "Nota máxima é 5"),
  comentario: z.string().trim().max(1000).nullable().optional(),
});

export type CriarAvaliacaoPrestadorInput = z.infer<typeof CriarAvaliacaoPrestadorSchema>;

export const FiltroPessoasSchema = z.object({
  q: z.string().trim().max(120).optional(),
  papel: z.enum(PAPEIS_PESSOA).optional(),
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

export type FiltroPessoasInput = z.infer<typeof FiltroPessoasSchema>;
