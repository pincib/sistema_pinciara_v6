import { z } from "zod";

export const PERFIS = ["gestor", "financeiro", "administrativo", "comercial"] as const;
export type PerfilUsuario = (typeof PERFIS)[number];

export const ACOES_PERMISSAO = ["ler", "escrever", "gerenciar"] as const;
export type AcaoPermissaoSistema = (typeof ACOES_PERMISSAO)[number];

export const PerfilSchema = z.enum(PERFIS, {
  error: "Perfil inválido",
});

export const AcaoPermissaoSchema = z.enum(ACOES_PERMISSAO, {
  error: "Ação de permissão inválida",
});

export const ItemMatrizPermissaoSchema = z.object({
  perfil: PerfilSchema,
  modulo: z.string().trim().min(1, "Módulo obrigatório").max(60),
  acao: AcaoPermissaoSchema,
  permitido: z.boolean(),
});

export const AtualizarMatrizPermissoesSchema = z.object({
  itens: z.array(ItemMatrizPermissaoSchema).min(1, "Informe ao menos um item da matriz"),
});

export type AtualizarMatrizPermissoesInput = z.infer<typeof AtualizarMatrizPermissoesSchema>;

export const EmailNormalizadoSchema = z
  .string()
  .trim()
  .min(3, "E-mail obrigatório")
  .email("E-mail inválido")
  .transform((v) => v.toLowerCase());

export const CriarUsuarioSchema = z.object({
  nome: z.string().trim().min(2, "Nome deve ter ao menos 2 caracteres").max(150),
  email: EmailNormalizadoSchema,
  telefone: z.string().trim().max(30).optional(),
  perfil: PerfilSchema,
});

export type CriarUsuarioInput = z.infer<typeof CriarUsuarioSchema>;

export const AtualizarUsuarioSchema = z
  .object({
    nome: z.string().trim().min(2, "Nome deve ter ao menos 2 caracteres").max(150).optional(),
    telefone: z.string().trim().max(30).nullable().optional(),
    perfil: PerfilSchema.optional(),
  })
  .refine(
    (dados) =>
      dados.nome !== undefined || dados.telefone !== undefined || dados.perfil !== undefined,
    { message: "Informe ao menos um campo para atualizar" },
  );

export type AtualizarUsuarioInput = z.infer<typeof AtualizarUsuarioSchema>;

export const LoginSchema = z.object({
  email: EmailNormalizadoSchema,
  senha: z.string().min(1, "Senha obrigatória"),
});

export const TrocarSenhaSchema = z.object({
  senhaAtual: z.string().min(1, "Senha atual obrigatória"),
  senhaNova: z.string().min(8, "Nova senha deve ter ao menos 8 caracteres").max(200),
});
