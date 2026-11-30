import { z } from "zod";

export const PERFIS = ["gestor", "financeiro", "administrativo", "comercial"] as const;
export type PerfilUsuario = (typeof PERFIS)[number];

/** Áreas Financeiro e Administrativo: o comercial nunca as vê, mesmo se religadas. */
export const MODULOS_FIN_ADM: ReadonlySet<string> = new Set([
  "financeiro",
  "conciliacao",
  "contratos",
  "operacoes",
  "indicador_financeiro",
]);

/** Módulos de governança e administração exclusivos do gestor. */
export const MODULOS_SOMENTE_GESTOR: ReadonlySet<string> = new Set([
  "nucleo",
  "integracoes",
  "indicador_administrativo",
]);

/** Gestor tem acesso total; comercial tem acesso total apenas fora de Fin/Adm e módulos exclusivos do gestor. */
export function perfilTemAcessoTotal(perfil: string, modulo: string): boolean {
  return (
    perfil === "gestor" ||
    (perfil === "comercial" && !MODULOS_FIN_ADM.has(modulo) && !MODULOS_SOMENTE_GESTOR.has(modulo))
  );
}

export const ACOES_PERMISSAO = ["ler", "escrever", "gerenciar"] as const;
export type AcaoPermissaoSistema = (typeof ACOES_PERMISSAO)[number];

export const ACOES_AUDITORIA = [
  "criar",
  "alterar",
  "apagar",
  "login",
  "logout",
  "falha_login",
  "estorno",
  "fechar_mes",
  "reabrir_mes",
  "exportar",
  "download_anexo",
] as const;

export type AcaoAuditoria = (typeof ACOES_AUDITORIA)[number];

export const FiltroAuditoriaSchema = z.object({
  entidade: z.string().trim().min(1).optional(),
  entidadeId: z.string().trim().min(1).optional(),
  usuarioId: z.coerce.number().int().positive().optional(),
  acao: z.enum(ACOES_AUDITORIA).optional(),
  inicio: z.string().trim().optional(),
  fim: z.string().trim().optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(25),
});

export type FiltroAuditoriaInput = z.infer<typeof FiltroAuditoriaSchema>;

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
