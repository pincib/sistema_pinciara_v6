import type {
  NomeListaSistema,
  TipoCampoPersonalizado,
  TipoRegistroCampo,
  TipoRegistroConfigCadastro,
} from "@pinciara/shared";
import type { Generated } from "kysely";

export type PerfilBanco = "gestor" | "financeiro" | "administrativo" | "comercial";

export interface SequenciaTabela {
  prefixo: string;
  proximo: number;
}

export interface ModulosAtivosTabela {
  nome: string;
  ativo: boolean;
  ativado_em: Date | null;
  desativado_em: Date | null;
}

export interface UsuariosTabela {
  id: Generated<number>;
  nome: string;
  email: string;
  telefone: string | null;
  perfil: PerfilBanco;
  senha_hash: string;
  ativo: boolean;
  trocar_senha: boolean;
  cor_tema: string | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
  deletado_em: Date | null;
}

export interface SessoesTabela {
  id: Buffer;
  usuario_id: number;
  csrf: string;
  criada_em: Generated<Date>;
  expira_em: Date;
  ultimo_uso_em: Generated<Date>;
  ip: string | null;
  user_agent: string | null;
  revogada_em: Date | null;
}

export type AcaoPermissaoBanco = "ler" | "escrever" | "gerenciar";

export interface MatrizPermissoesTabela {
  perfil: PerfilBanco;
  modulo: string;
  acao: AcaoPermissaoBanco;
  permitido: boolean;
}

export type AcaoAuditoriaBanco =
  | "criar"
  | "alterar"
  | "apagar"
  | "login"
  | "logout"
  | "falha_login"
  | "estorno"
  | "fechar_mes"
  | "reabrir_mes"
  | "exportar"
  | "download_anexo";

export interface AuditoriaTabela {
  id: Generated<bigint>;
  criado_em: Date;
  usuario_id: number | null;
  ip: string | null;
  acao: AcaoAuditoriaBanco;
  entidade: string;
  entidade_id: string | null;
  antes: unknown | null;
  depois: unknown | null;
  hash_anterior: string;
  hash: string;
}

export interface CamposPersonalizadosTabela {
  id: Generated<number>;
  tipo_registro: TipoRegistroCampo;
  chave: string;
  rotulo: string;
  tipo_campo: TipoCampoPersonalizado;
  opcoes: unknown | null;
  obrigatorio: boolean;
  ativo: boolean;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface ListasSistemaTabela {
  id: Generated<number>;
  lista: NomeListaSistema;
  codigo: string | null;
  nome: string;
  ativo: boolean;
  ordem: number;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface ConfiguracoesCadastrosTabela {
  tipo_registro: TipoRegistroConfigCadastro;
  campo: string;
  rotulo: string;
  ativo: boolean;
  obrigatorio: boolean;
  travado_prd: boolean;
  atualizado_em: Generated<Date>;
}

export interface BancoDados {
  sequencias: SequenciaTabela;
  modulos_ativos: ModulosAtivosTabela;
  usuarios: UsuariosTabela;
  sessoes: SessoesTabela;
  matriz_permissoes: MatrizPermissoesTabela;
  auditoria: AuditoriaTabela;
  campos_personalizados: CamposPersonalizadosTabela;
  listas_sistema: ListasSistemaTabela;
  configuracoes_cadastros: ConfiguracoesCadastrosTabela;
}
