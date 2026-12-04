import type {
  CategoriaAnexo,
  ColunaAtualizacaoBimestral,
  CorEtiquetaNegocio,
  EntidadeAnexo,
  EntidadeImportacao,
  EstadoPlaca,
  FinalidadeImovel,
  IndiceReajuste,
  MaterialPlaca,
  NomeListaSistema,
  PapelPessoa,
  PretensaoImovel,
  PretensaoPlaca,
  StatusAnexo,
  StatusCobranca,
  StatusContrato,
  StatusGarantia,
  StatusLoteImportacao,
  TipoAviso,
  TipoCampoPersonalizado,
  TipoEventoContrato,
  TipoFeriado,
  TipoGarantia,
  TipoImovel,
  TipoItemCobranca,
  TipoLocacao,
  TipoPessoa,
  TipoRegistroCampo,
  TipoRegistroConfigCadastro,
} from "@pinciara/shared";
import type { ColumnType, Generated } from "kysely";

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
  usuario_id: number | null;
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

export interface EdificiosTabela {
  id: Generated<number>;
  codigo: string;
  nome: string;
  endereco: string;
  administradora: string | null;
  observacoes: string | null;
  versao: Generated<number>;
  criado_por: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
  deletado_em: Date | null;
}

export interface ImoveisTabela {
  id: Generated<number>;
  codigo: string;
  tipo_imovel: TipoImovel;
  edificio_id: number | null;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string | null;
  cidade: string;
  estado: string;
  cep: string;
  pretensao: PretensaoImovel;
  finalidade: FinalidadeImovel;
  locado: boolean;
  local_chaves: string;
  iptu_inscricao: string | null;
  funesbom_inscricao: string | null;
  observacoes: string | null;
  descricao: string | null;
  condicoes_comerciais: string | null;
  pendente: boolean;
  ativo: Generated<boolean>;
  inativado_em: Date | null;
  campos: unknown;
  versao: Generated<number>;
  criado_por: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
  deletado_em: Date | null;
}

export interface ImovelDetalhesTabela {
  imovel_id: number;
  metragem_m2: string | null;
  salas: number | null;
  quartos: number | null;
  banheiros: number | null;
  lavabos: number | null;
  vagas_cobertas: number;
  vagas_descobertas: number;
  infraestrutura: unknown;
  servicos: unknown;
  lazer: unknown;
  social: unknown;
  intima: unknown;
  caracteristicas: unknown;
}

export interface ImovelPisosTabela {
  imovel_id: number;
  tipo_piso_id: number;
}

export interface ImoveisCodigosHistoricoTabela {
  codigo: string;
  imovel_id: number;
  substituido_em: Generated<Date>;
}

export interface ImovelProprietariosTabela {
  imovel_id: number;
  pessoa_id: number;
  cota_pb: number;
  ativo: boolean;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface PlacasTabela {
  id: Generated<number>;
  codigo: string;
  altura_cm: number;
  comprimento_cm: number;
  material: MaterialPlaca;
  pretensao: PretensaoPlaca;
  estado: EstadoPlaca;
  imovel_id: number | null;
  data_instalacao: string | null;
  data_expiracao: string | null;
  data_remocao: string | null;
  responsavel_id: number | null;
  foto_anexo_id: number | null;
  observacoes: string | null;
  versao: Generated<number>;
  criado_por: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
  deletado_em: Date | null;
}

export interface PlacaMovimentosTabela {
  id: Generated<bigint>;
  placa_id: number;
  usuario_id: number | null;
  de_estado: string | null;
  para_estado: EstadoPlaca;
  de_imovel_id: number | null;
  para_imovel_id: number | null;
  observacao: string | null;
  criado_em: Generated<Date>;
}

export interface PlacaMinimosTabela {
  material: MaterialPlaca;
  altura_cm: number;
  comprimento_cm: number;
  pretensao: PretensaoPlaca;
  quantidade_minima: number;
  atualizado_em: Generated<Date>;
}

export interface AnexosTabela {
  id: Generated<number>;
  entidade_tipo: EntidadeAnexo;
  entidade_id: number;
  categoria: CategoriaAnexo;
  nome_original: string;
  mime: string;
  tamanho_bytes: number;
  sha256: string | null;
  drive_file_id: string;
  status: StatusAnexo;
  criado_por: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
  deletado_em: Date | null;
}

export interface LotesImportacaoTabela {
  uuid: Generated<string>;
  entidade: EntidadeImportacao;
  nome_arquivo: string;
  sha256: string;
  status: StatusLoteImportacao;
  separador: ";" | ",";
  colunas: unknown;
  linhas: unknown;
  mapeamento: unknown;
  erros_validacao: unknown;
  criado_por: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
  desfeito_em: Date | null;
}

export interface LotesImportacaoItensTabela {
  lote_uuid: string;
  entidade: EntidadeImportacao;
  entidade_id: number;
  versao_gravada: number;
}

export interface ContratosTabela {
  id: Generated<number>;
  codigo: string;
  imovel_id: number;
  fiador_id: number | null;
  status: StatusContrato;
  tipo_locacao: TipoLocacao;
  inicio: string;
  fim: string;
  data_base: string;
  dia_vencimento: number;
  aluguel_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  taxa_adm_pb: number;
  indice_reajuste: IndiceReajuste;
  multa_rescisao_meses: number;
  multa_rescisao_centavos: ColumnType<
    bigint | null,
    string | bigint | null,
    string | bigint | null
  >;
  observacoes: string | null;
  campos: unknown;
  ativado_em: Date | null;
  encerrado_em: Date | null;
  versao: Generated<number>;
  criado_por: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
  deletado_em: Date | null;
}

export interface ContratoInquilinosTabela {
  contrato_id: number;
  pessoa_id: number;
  cota_pb: number;
  ativo: boolean;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface GarantiasTabela {
  id: Generated<number>;
  contrato_id: number;
  tipo: TipoGarantia;
  status: StatusGarantia;
  fiador_pessoa_id: number | null;
  valor_centavos: ColumnType<bigint | null, string | bigint | null, string | bigint | null>;
  apolice_ou_titulo: string | null;
  seguradora: string | null;
  observacoes: string | null;
  versao: Generated<number>;
  criado_por: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface IndicesEconomicosTabela {
  id: Generated<number>;
  indice: IndiceReajuste;
  competencia: string;
  variacao_pb: number;
  acumulado_12m_pb: number | null;
  criado_por: number | null;
  criado_em: Generated<Date>;
}

export interface ReajustesTabela {
  id: Generated<number>;
  contrato_id: number;
  indice: IndiceReajuste;
  competencia: string;
  data_aniversario: string;
  aluguel_anterior_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  variacao_indice_pb: number;
  variacao_aplicada_pb: number;
  aluguel_reajustado_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  deflacao_bloqueada: boolean;
  permitir_deflacao: boolean;
  criado_por: number | null;
  criado_em: Generated<Date>;
}

export interface ContratoEventosTabela {
  id: Generated<bigint>;
  contrato_id: number;
  tipo: TipoEventoContrato;
  data_evento: string;
  payload: unknown;
  criado_por: number | null;
  criado_em: Generated<Date>;
}

export interface ModelosContratoTabela {
  id: Generated<number>;
  chave: string;
  titulo: string;
  texto_original: string;
  versao_atual: number;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface ModelosContratoVersoesTabela {
  id: Generated<number>;
  modelo_id: number;
  versao: number;
  titulo: string;
  texto: string;
  criado_por: number | null;
  criado_em: Generated<Date>;
}

export interface FeriadosTabela {
  data: string;
  descricao: string;
  tipo: TipoFeriado;
}

export interface IrrfFaixasTabela {
  vigencia_inicio: string;
  faixa: number;
  limite_inferior_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  limite_superior_centavos: ColumnType<
    bigint | null,
    string | bigint | null,
    string | bigint | null
  >;
  aliquota_pb: number;
  deducao_centavos: ColumnType<bigint, string | bigint, string | bigint>;
}

export interface CobrancasTabela {
  id: Generated<number>;
  contrato_id: number;
  competencia: string;
  vencimento_base: string;
  vencimento_efetivo: string;
  valor_nominal_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  pro_rata: boolean;
  dias_vigencia: number;
  dias_mes: number;
  status: StatusCobranca;
  observacoes: string | null;
  versao: Generated<number>;
  criado_por: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface CobrancaItensTabela {
  id: Generated<number>;
  cobranca_id: number;
  tipo: TipoItemCobranca;
  descricao: string;
  valor_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  repassavel: boolean;
  recobrado_de_despesa_id: number | null;
  criado_por: number | null;
  criado_em: Generated<Date>;
}

export interface BaixasTabela {
  id: Generated<number>;
  cobranca_id: number;
  data_pagamento: string;
  forma: string;
  valor_nominal_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  multa_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  juros_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  total_devido_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  valor_pago_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  excedente_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  status: Generated<string>;
  origem: Generated<string>;
  motivo_estorno: string | null;
  estornado_em: Date | null;
  estornado_por: number | null;
  observacoes: string | null;
  registrado_por: number | null;
  criado_em: Generated<Date>;
}

export interface CreditosContratoTabela {
  id: Generated<number>;
  contrato_id: number;
  baixa_origem_id: number;
  valor_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  saldo_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  status: Generated<string>;
  criado_em: Generated<Date>;
}

export interface RazaoTabela {
  id: Generated<bigint>;
  seq: ColumnType<bigint, string | bigint, string | bigint>;
  data: string;
  competencia: string;
  tipo: string;
  categoria: string;
  valor_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  saldo_acumulado_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  referencia_tipo: string | null;
  referencia_id: ColumnType<bigint | null, string | bigint | null, string | bigint | null>;
  descricao: string | null;
  criado_em: Generated<Date>;
  hash_anterior: string;
  hash: string;
}

export interface RepassesTabela {
  id: Generated<number>;
  cobranca_id: number;
  baixa_id: number;
  proprietario_pessoa_id: number;
  cota_pb: number;
  base_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  taxa_administracao_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  irrf_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  valor_liquido_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  status: Generated<string>;
  previsto_para: string;
  autorizado_em: Date | null;
  autorizado_por: number | null;
  transferido_em: Date | null;
  transferido_por: number | null;
  observacoes: string | null;
  versao: Generated<number>;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface DespesasTabela {
  id: Generated<number>;
  codigo: string;
  imovel_id: number;
  contrato_id: number | null;
  categoria: string;
  descricao: string;
  valor_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  vencimento: string;
  competencia: string;
  favorecido: string;
  favorecido_id: number | null;
  recobrar: Generated<boolean>;
  recorrencia_id: number | null;
  status: Generated<string>;
  paga_em: string | null;
  motivo_cancelamento: string | null;
  observacoes: string | null;
  versao: Generated<number>;
  criado_por: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface ReguaNotificacoesTabela {
  id: Generated<number>;
  cobranca_id: number;
  etapa: string;
  status: Generated<string>;
  enviado_realmente: Generated<boolean>;
  texto: string;
  gerado_em: Generated<Date>;
}

export interface FechamentosMesTabela {
  competencia: string;
  status: Generated<string>;
  fechado_por: number | null;
  fechado_em: Date | null;
  reaberto_por: number | null;
  reaberto_em: Date | null;
  motivo_reabertura: string | null;
  simulacao: unknown;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface GradeMarcasTabela {
  id: Generated<number>;
  contrato_id: number;
  competencia: string;
  marca: string;
  observacao: string | null;
  marcado_por: number | null;
  atualizado_em: Generated<Date>;
}

export interface ArquivosBancariosTabela {
  id: Generated<number>;
  nome_arquivo: string;
  formato: string;
  hash_sha256: string;
  banco_codigo: string | null;
  total_linhas: number;
  candidatas_baixa: number;
  ignoradas: number;
  enviado_por: number | null;
  criado_em: Generated<Date>;
}

export interface ConciliacaoItensTabela {
  id: Generated<number>;
  arquivo_id: number;
  linha_numero: number;
  tipo_ocorrencia: string;
  nosso_numero: string | null;
  seu_numero: string | null;
  documento_ref: string | null;
  data_ocorrencia: string | null;
  data_credito: string | null;
  valor_centavos: ColumnType<bigint, string | bigint, string | bigint>;
  status: string;
  cobranca_id: number | null;
  baixa_id: number | null;
  motivo_classificacao: string | null;
  justificativa_resolucao: string | null;
  resolvido_por: number | null;
  resolvido_em: Date | null;
  criado_em: Generated<Date>;
}

export interface LeadsTabela {
  id: Generated<number>;
  codigo: string;
  tipo_registro: "lead" | "contato";
  nome: string;
  telefone: string | null;
  email: string | null;
  portal_origem_id: number | null;
  corretor_id: number | null;
  etapa: "novo" | "contato" | "visita" | "proposta" | "negociacao" | "ganho" | "perdido";
  motivo_perda:
    | "preco"
    | "localizacao"
    | "comprou_outro"
    | "desistiu"
    | "sem_contato"
    | "outro"
    | null;
  motivo_detalhe: string | null;
  status_sla: "pendente" | "cumprido" | "estourado";
  data_limite_sla: Date | null;
  data_primeiro_contato: Date | null;
  orcamento_centavos: bigint | null;
  preferencias: string | null;
  campos: Record<string, unknown>;
  versao: Generated<number>;
  criado_por: number | null;
  inquilino_pessoa_id: number | null;
  deletado_em: Date | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface LeadImoveisTabela {
  lead_id: number;
  imovel_id: number;
  prioridade: number;
  interesse: "alto" | "medio" | "baixo";
  criado_em: Generated<Date>;
}

export interface LeadHistoricoEtapasTabela {
  id: Generated<number>;
  lead_id: number;
  de_etapa: "novo" | "contato" | "visita" | "proposta" | "negociacao" | "ganho" | "perdido";
  para_etapa: "novo" | "contato" | "visita" | "proposta" | "negociacao" | "ganho" | "perdido";
  motivo: string | null;
  usuario_id: number | null;
  criado_em: Generated<Date>;
}

export interface LeadInteracoesTabela {
  id: Generated<number>;
  lead_id: number;
  canal: "telefone" | "whatsapp" | "email" | "presencial" | "portal";
  direcao: "recebida" | "realizada";
  resultado: string;
  realizada_em: Generated<Date>;
  usuario_id: number | null;
  criado_em: Generated<Date>;
}

export interface LeadFollowupsTabela {
  id: Generated<number>;
  lead_id: number;
  tipo: "ligacao" | "telefone" | "whatsapp" | "email" | "visita" | "retorno" | "outro";
  data_agendada: string;
  observacao: string | null;
  status: "pendente" | "concluido" | "cancelado";
  usuario_id: number | null;
  concluido_em: Date | null;
  criado_em: Generated<Date>;
}

export interface LeadReatribuicoesTabela {
  id: Generated<number>;
  lead_id: number;
  de_corretor_id: number | null;
  para_corretor_id: number;
  de_usuario_id: number | null;
  para_usuario_id: number | null;
  motivo: string;
  origem: "manual" | "sla";
  autor_usuario_id: number | null;
  criado_em: Generated<Date>;
}

export interface ModelosMensagemTabela {
  id: Generated<number>;
  chave: "followup_lead" | "atualizacao_bimestral";
  titulo: string;
  texto_original: string;
  texto: string;
  versao: number;
  autor_id: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface ModelosMensagemVersoesTabela {
  id: Generated<number>;
  modelo_id: number;
  chave: "followup_lead" | "atualizacao_bimestral";
  versao: number;
  texto: string;
  autor_id: number | null;
  criado_em: Generated<Date>;
}

export interface ManutencoesTabela {
  id: Generated<number>;
  codigo: string;
  imovel_id: number;
  contrato_id: number | null;
  categoria: string;
  descricao: string;
  prioridade: "baixa" | "media" | "alta" | "urgente";
  responsavel_custo: "proprietario" | "inquilino" | "imobiliaria";
  estado:
    | "aberta"
    | "aguardando_aprovacao"
    | "aprovada"
    | "em_execucao"
    | "concluida"
    | "cancelada";
  teto_aplicado_centavos: bigint;
  prestador_id: number | null;
  despesa_id: number | null;
  cobranca_id: number | null;
  recorrente: boolean;
  observacoes: string | null;
  versao: Generated<number>;
  criado_por: number | null;
  deletado_em: Date | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface ManutencaoOrcamentosTabela {
  id: Generated<number>;
  manutencao_id: number;
  fornecedor_pessoa_id: number;
  valor_centavos: bigint;
  descricao: string | null;
  aprovado: boolean;
  aprovado_por: "sistema" | "proprietario" | null;
  justificativa: string | null;
  aprovado_em: Date | null;
  criado_por: number | null;
  criado_em: Generated<Date>;
}

export interface VistoriasTabela {
  id: Generated<number>;
  codigo: string;
  imovel_id: number;
  contrato_id: number | null;
  tipo: "entrada" | "saida" | "cautelar" | "rotina";
  data: string;
  laudo_emitido_em: Date | null;
  prazo_contestacao_ate: string | null;
  estado: "rascunho" | "emitida" | "contestada" | "encerrada";
  contestacao_texto: string | null;
  contestada_em: Date | null;
  observacoes: string | null;
  versao: Generated<number>;
  criado_por: number | null;
  deletado_em: Date | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface VistoriaItensTabela {
  id: Generated<number>;
  vistoria_id: number;
  comodo: string;
  item: string;
  estado: "excelente" | "bom" | "regular" | "ruim" | "danificado" | "faltante";
  observacao: string | null;
  anexo_ids: number[];
  criado_por: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface SegurosTabela {
  id: Generated<number>;
  codigo: string;
  imovel_id: number;
  contrato_id: number | null;
  seguradora: string;
  apolice: string;
  vigencia_inicio: string;
  vigencia_fim: string;
  cobertura_centavos: bigint;
  premio_centavos: bigint;
  estado: "ativo" | "a_vencer" | "vencido" | "cancelado";
  alerta_enviado_em: Date | null;
  motivo_cancelamento: string | null;
  observacoes: string | null;
  versao: Generated<number>;
  criado_por: number | null;
  deletado_em: Date | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface SeguroSinistrosTabela {
  id: Generated<number>;
  seguro_id: number;
  numero: string;
  data_ocorrencia: string;
  descricao: string;
  valor_reclamado_centavos: bigint;
  valor_indenizado_centavos: bigint | null;
  estado: "aberto" | "liquidado" | "recusado";
  criado_por: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface TributosImovelTabela {
  id: Generated<number>;
  imovel_id: number;
  tipo: "iptu" | "taxa_lixo" | "funesbom" | "condominio";
  exercicio: number;
  numero_cota: number;
  competencia: string;
  valor_centavos: bigint;
  vencimento: string;
  pago_em: string | null;
  comprovante_anexo_id: number | null;
  observacoes: string | null;
  criado_por: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface TrocasTitularidadeTabela {
  id: Generated<number>;
  imovel_id: number;
  contrato_id: number;
  concessionaria: "luz" | "agua" | "gas" | "outra";
  protocolo: string | null;
  estado: "pendente" | "em_andamento" | "concluida" | "indeferida";
  justificativa: string | null;
  observacoes: string | null;
  criado_por: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface KanbanQuadrosTabela {
  id: Generated<number>;
  nome: string;
  tipo: "tarefas" | "funil_interno" | "geral";
  imovel_id: number | null;
  criado_por: number | null;
  deletado_em: Date | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface KanbanColunasTabela {
  id: Generated<number>;
  quadro_id: number;
  nome: string;
  posicao: bigint;
  regra: "motivo_obrigatorio" | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface KanbanCardsTabela {
  id: Generated<number>;
  quadro_id: number;
  coluna_id: number;
  titulo: string;
  descricao: string | null;
  responsavel_id: number | null;
  prazo: string | null;
  prioridade: "baixa" | "media" | "alta" | "urgente";
  imovel_id: number | null;
  lead_id: number | null;
  contrato_id: number | null;
  motivo_perda: string | null;
  posicao: bigint;
  versao: Generated<number>;
  campos: Record<string, unknown>;
  criado_por: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface KanbanChecklistTabela {
  id: Generated<number>;
  card_id: number;
  texto: string;
  feito: boolean;
  posicao: bigint;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface KanbanRotulosTabela {
  id: Generated<number>;
  quadro_id: number;
  nome: string;
  cor: string;
}

export interface KanbanCardRotulosTabela {
  card_id: number;
  rotulo_id: number;
}

export interface AgendaEventosTabela {
  id: Generated<number>;
  usuario_id: number;
  titulo: string;
  descricao: string | null;
  inicio: Date;
  fim: Date;
  dia_inteiro: boolean;
  visibilidade: "privado" | "publico" | "perfis" | "pessoas";
  visivel_perfis: string[];
  imovel_id: number | null;
  lead_id: number | null;
  regra_recorrencia: "semanal" | "mensal" | "a_cada_n_meses" | null;
  recorrencia_n: number | null;
  serie_id: string | null;
  origem: "manual" | "vencimento" | "visita" | "vistoria" | "followup" | "ciclo_bimestral";
  origem_ref: string | null;
  criado_por: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface AgendaParticipantesTabela {
  evento_id: number;
  usuario_id: number;
}

export interface AgendaTokensTabela {
  usuario_id: number;
  token_hash: string;
  criado_em: Generated<Date>;
  revogado_em: Date | null;
}

export interface ProdutividadeObservacoesTabela {
  id: Generated<number>;
  card_id: number | null;
  evento_id: number | null;
  autor_id: number;
  texto: string;
  criado_em: Generated<Date>;
  deletado_em: Date | null;
}

export interface NotasTabela {
  id: Generated<number>;
  parent_id: number | null;
  titulo: string;
  conteudo: Record<string, unknown>;
  favorita: boolean;
  estado: "ativa" | "arquivada" | "lixeira";
  arquivado_em: Date | null;
  imovel_id: number | null;
  lead_id: number | null;
  pessoa_id: number | null;
  versao: Generated<number>;
  posicao: bigint;
  criado_por: number | null;
  deletado_em: Date | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface NotaVersoesTabela {
  id: Generated<number>;
  nota_id: number;
  versao: number;
  titulo: string;
  conteudo: Record<string, unknown>;
  criado_por: number | null;
  criado_em: Generated<Date>;
}

export interface ColunaTabelaLivreEsquema {
  id: string;
  nome: string;
  tipo: "texto" | "inteiro" | "dinheiro" | "booleano" | "data" | "selecao";
  opcoes?: string[] | undefined;
  ativa: boolean;
}

export interface TabelasLivresTabela {
  id: Generated<number>;
  nome: string;
  esquema: ColunaTabelaLivreEsquema[];
  imovel_id: number | null;
  criado_por: number | null;
  deletado_em: Date | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface TabelaLivreLinhasTabela {
  id: Generated<number>;
  tabela_id: number;
  dados: Record<string, unknown>;
  versao: Generated<number>;
  criado_por: number | null;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface NegociosCiclosTabela {
  id: Generated<number>;
  inicio: string;
  duracao_dias: number;
  estado: "aberto" | "encerrado";
  encerrado_em: Date | null;
  criado_por: number | null;
  criado_em: Generated<Date>;
}

export interface NegociosCartoesTabela {
  id: Generated<number>;
  ciclo_id: number;
  proprietario_pessoa_id: number;
  coluna: ColunaAtualizacaoBimestral;
  ultimo_contato_em: Date | null;
  ultimo_atualizado_em: Date | null;
  versao: Generated<number>;
  criado_em: Generated<Date>;
  atualizado_em: Generated<Date>;
}

export interface NegociosEtiquetasTabela {
  proprietario_pessoa_id: number;
  cor: CorEtiquetaNegocio;
  texto: Generated<string>;
  atualizado_em: Generated<Date>;
}

export interface NegociosContatosTabela {
  id: Generated<number>;
  cartao_id: number;
  canal: "whatsapp";
  usuario_id: number | null;
  criado_em: Generated<Date>;
}

export interface JobsExecucoesTabela {
  id: Generated<number>;
  nome: string;
  iniciado_em: Generated<Date>;
  terminado_em: Date | null;
  resultado: Record<string, unknown> | null;
  erro: string | null;
}

export interface AvisosTabela {
  id: Generated<number>;
  usuario_id: number;
  tipo: TipoAviso;
  mensagem: string;
  link: string | null;
  lido_em: Date | null;
  criado_em: Generated<Date>;
  origem_chave: string;
}

export interface PreferenciasAvisosTabela {
  usuario_id: number;
  sino: boolean;
  atualizado_em: Generated<Date>;
}

export interface AjudaMarcasTabela {
  usuario_id: number;
  bloco: string;
  visto_em: Generated<Date>;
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
  edificios: EdificiosTabela;
  imoveis: ImoveisTabela;
  imovel_detalhes: ImovelDetalhesTabela;
  imovel_pisos: ImovelPisosTabela;
  imoveis_codigos_historico: ImoveisCodigosHistoricoTabela;
  imovel_proprietarios: ImovelProprietariosTabela;
  placas: PlacasTabela;
  placa_movimentos: PlacaMovimentosTabela;
  placa_minimos: PlacaMinimosTabela;
  anexos: AnexosTabela;
  lotes_importacao: LotesImportacaoTabela;
  lotes_importacao_itens: LotesImportacaoItensTabela;
  contratos: ContratosTabela;
  contrato_inquilinos: ContratoInquilinosTabela;
  garantias: GarantiasTabela;
  indices_economicos: IndicesEconomicosTabela;
  reajustes: ReajustesTabela;
  contrato_eventos: ContratoEventosTabela;
  modelos_contrato: ModelosContratoTabela;
  modelos_contrato_versoes: ModelosContratoVersoesTabela;
  feriados: FeriadosTabela;
  irrf_faixas: IrrfFaixasTabela;
  cobrancas: CobrancasTabela;
  cobranca_itens: CobrancaItensTabela;
  baixas: BaixasTabela;
  creditos_contrato: CreditosContratoTabela;
  razao: RazaoTabela;
  repasses: RepassesTabela;
  despesas: DespesasTabela;
  regua_notificacoes: ReguaNotificacoesTabela;
  fechamentos_mes: FechamentosMesTabela;
  grade_marcas: GradeMarcasTabela;
  arquivos_bancarios: ArquivosBancariosTabela;
  conciliacao_itens: ConciliacaoItensTabela;
  leads: LeadsTabela;
  lead_imoveis: LeadImoveisTabela;
  lead_historico_etapas: LeadHistoricoEtapasTabela;
  lead_interacoes: LeadInteracoesTabela;
  lead_followups: LeadFollowupsTabela;
  lead_reatribuicoes: LeadReatribuicoesTabela;
  modelos_mensagem: ModelosMensagemTabela;
  modelos_mensagem_versoes: ModelosMensagemVersoesTabela;
  manutencoes: ManutencoesTabela;
  manutencao_orcamentos: ManutencaoOrcamentosTabela;
  vistorias: VistoriasTabela;
  vistoria_itens: VistoriaItensTabela;
  seguros: SegurosTabela;
  seguro_sinistros: SeguroSinistrosTabela;
  tributos_imovel: TributosImovelTabela;
  trocas_titularidade: TrocasTitularidadeTabela;
  kanban_quadros: KanbanQuadrosTabela;
  kanban_colunas: KanbanColunasTabela;
  kanban_cards: KanbanCardsTabela;
  kanban_checklist: KanbanChecklistTabela;
  kanban_rotulos: KanbanRotulosTabela;
  kanban_card_rotulos: KanbanCardRotulosTabela;
  agenda_eventos: AgendaEventosTabela;
  agenda_participantes: AgendaParticipantesTabela;
  agenda_tokens: AgendaTokensTabela;
  produtividade_observacoes: ProdutividadeObservacoesTabela;
  notas: NotasTabela;
  nota_versoes: NotaVersoesTabela;
  tabelas_livres: TabelasLivresTabela;
  tabela_livre_linhas: TabelaLivreLinhasTabela;
  negocios_ciclos: NegociosCiclosTabela;
  negocios_cartoes: NegociosCartoesTabela;
  negocios_contatos: NegociosContatosTabela;
  negocios_etiquetas: NegociosEtiquetasTabela;
  jobs_execucoes: JobsExecucoesTabela;
  avisos: AvisosTabela;
  preferencias_avisos: PreferenciasAvisosTabela;
  ajuda_marcas: AjudaMarcasTabela;
}
