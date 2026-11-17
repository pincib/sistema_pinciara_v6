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

export interface BancoDados {
  sequencias: SequenciaTabela;
  modulos_ativos: ModulosAtivosTabela;
  usuarios: UsuariosTabela;
  sessoes: SessoesTabela;
  matriz_permissoes: MatrizPermissoesTabela;
}
