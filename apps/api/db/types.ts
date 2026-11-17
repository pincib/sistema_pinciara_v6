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

export interface BancoDados {
  sequencias: SequenciaTabela;
  modulos_ativos: ModulosAtivosTabela;
  usuarios: UsuariosTabela;
}
