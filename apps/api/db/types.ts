import type {
  NomeListaSistema,
  PapelPessoa,
  TipoCampoPersonalizado,
  TipoPessoa,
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

export interface PessoasTabela {
  id: Generated<number>;
  codigo: string;
  tipo_pessoa: TipoPessoa;
  nome: string;
  cpf_cnpj: string | null;
  telefone: string | null;
  email: string | null;
  emails_extras: unknown;
  nascimento: string | null;
  rg: string | null;
  profissao: string | null;
  endereco: unknown | null;
  observacoes: string | null;
  papel_principal: PapelPessoa;
  pendente: boolean;
  campos: unknown;
  versao: Generated<number>;
  criado_por: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
  deletado_em: Date | null;
}

export interface PessoaPapeisTabela {
  pessoa_id: number;
  papel: PapelPessoa;
  criado_em: Generated<Date>;
}

export interface PessoaProprietarioTabela {
  pessoa_id: number;
  pix_chave: string | null;
  banco: string | null;
  agencia: string | null;
  conta: string | null;
  dia_repasse: number | null;
}

export interface PessoaInquilinoTabela {
  pessoa_id: number;
  imovel_referencia_id: number;
  portal_origem_id: number;
  renda_centavos: bigint | null;
  garantia_observacao: string | null;
}

export interface PessoaCorretorTabela {
  pessoa_id: number;
  creci: string | null;
}

export interface PessoaFornecedorTabela {
  pessoa_id: number;
  ramo: string | null;
}

export interface PessoaFiadorTabela {
  pessoa_id: number;
  renda_centavos: bigint | null;
  patrimonio_centavos: bigint | null;
}

export interface PessoaPrestadorTabela {
  pessoa_id: number;
  servico_prestado: string | null;
  observacoes_internas: string | null;
}

export interface PrestadorAvaliacoesTabela {
  id: Generated<number>;
  pessoa_id: number;
  papel: "prestador";
  nota: number;
  comentario: string | null;
  autor_id: number | null;
  criado_em: Generated<Date>;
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
  pessoas: PessoasTabela;
  pessoa_papeis: PessoaPapeisTabela;
  pessoa_proprietario: PessoaProprietarioTabela;
  pessoa_inquilino: PessoaInquilinoTabela;
  pessoa_corretor: PessoaCorretorTabela;
  pessoa_fornecedor: PessoaFornecedorTabela;
  pessoa_fiador: PessoaFiadorTabela;
  pessoa_prestador: PessoaPrestadorTabela;
  prestador_avaliacoes: PrestadorAvaliacoesTabela;
}
