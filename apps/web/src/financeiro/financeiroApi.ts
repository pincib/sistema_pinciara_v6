import type {
  AdicionarRubricaInput,
  AtualizarFeriadosInput,
  CriarDespesaInput,
  CriarDespesasRecorrentesInput,
  CriarVigenciaIrrfInput,
  EtapaRegua,
  FormaPagamentoBaixa,
  MarcaGrade,
  StatusCobranca,
  StatusDespesa,
  StatusRepasse,
  TipoFeriado,
  TipoItemCobranca,
  TipoRazao,
} from "@pinciara/shared";
import { requisitarApi } from "../api/cliente.js";

export interface CobrancaItemDto {
  id: number;
  cobranca_id: number;
  tipo: TipoItemCobranca;
  descricao: string;
  valor_centavos: string;
  repassavel: boolean;
  recobrado_de_despesa_id: number | null;
  criado_em: string;
}

export interface BaixaDto {
  id: number;
  cobranca_id: number;
  data_pagamento: string;
  valor_nominal_centavos: string;
  multa_centavos: string;
  juros_centavos: string;
  total_devido_centavos: string;
  valor_pago_centavos: string;
  excedente_centavos: string;
  forma: FormaPagamentoBaixa;
  observacoes: string | null;
  status: "ativa" | "estornada";
  motivo_estorno: string | null;
  estornado_em: string | null;
  criado_em: string;
}

export interface CobrancaDto {
  id: number;
  contrato_id: number;
  contrato_codigo: string;
  imovel_id: number;
  imovel_codigo: string;
  competencia: string;
  vencimento_base: string;
  vencimento_efetivo: string;
  valor_nominal_centavos: string;
  pro_rata: boolean;
  dias_vigencia: number;
  dias_mes: number;
  status: StatusCobranca;
  observacoes: string | null;
  versao: number;
  criado_em: string;
  atualizado_em: string;
  itens: CobrancaItemDto[];
  baixas: BaixaDto[];
}

export interface SimulacaoEncargosDto {
  cobranca_id: number;
  status: string;
  vencimento_efetivo: string;
  data_pagamento: string;
  dias_atraso: number;
  valor_nominal_centavos: string;
  multa_centavos: string;
  juros_centavos: string;
  total_devido_centavos: string;
}

export interface RepasseDto {
  id: number;
  cobranca_id: number;
  baixa_id: number;
  proprietario_pessoa_id: number;
  proprietario_nome?: string;
  proprietario_tipo_pessoa?: string;
  competencia?: string;
  contrato_codigo?: string;
  cota_pb: number;
  base_centavos: string;
  taxa_administracao_centavos: string;
  irrf_centavos: string;
  valor_liquido_centavos: string;
  status: StatusRepasse;
  previsto_para: string;
  autorizado_em: string | null;
  autorizado_por: number | null;
  transferido_em: string | null;
  transferido_por: number | null;
  observacoes: string | null;
  versao: number;
  criado_em: string;
  atualizado_em: string;
}

export interface DespesaDto {
  id: number;
  codigo: string;
  imovel_id: number;
  contrato_id: number | null;
  categoria: string;
  descricao: string;
  valor_centavos: string;
  vencimento: string;
  competencia: string;
  favorecido: string;
  favorecido_id: number | null;
  recobrar: boolean;
  recorrencia_id: number | null;
  status: StatusDespesa;
  paga_em: string | null;
  motivo_cancelamento: string | null;
  observacoes: string | null;
  versao: number;
  criado_em: string;
  atualizado_em: string;
  aviso: "possivel_duplicada" | null;
  duplicada_de_id?: number | null;
}

export interface FaixaAgingDto {
  faixa: string;
  quantidade: number;
  valor_nominal_centavos: string;
  total_com_encargos_centavos: string;
}

export interface InadimplenteItemDto {
  cobranca_id: number;
  contrato_id: number;
  contrato_codigo: string;
  imovel_id: number;
  imovel_codigo: string;
  competencia: string;
  vencimento_efetivo: string;
  dias_atraso: number;
  faixa: string;
  valor_nominal_centavos: string;
  multa_centavos: string;
  juros_centavos: string;
  total_atualizado_centavos: string;
}

export interface InadimplenciaRespostaDto {
  data_referencia: string;
  total_inadimplentes: number;
  valor_total_nominal_centavos: string;
  valor_total_atualizado_centavos: string;
  faixas: FaixaAgingDto[];
  itens: InadimplenteItemDto[];
}

export interface SimulacaoReguaItemDto {
  id: number;
  cobranca_id: number;
  competencia: string;
  vencimento_efetivo: string;
  etapa: EtapaRegua;
  status: "simulado";
  enviado_realmente: false;
  texto: string;
  gerado_em: string;
}

export interface RegistroRazaoDto {
  id: string;
  seq: string;
  data: string;
  competencia: string;
  tipo: TipoRazao;
  categoria: string;
  valor_centavos: string;
  saldo_acumulado_centavos: string;
  referencia_tipo: string | null;
  referencia_id: string | null;
  descricao: string | null;
  criado_em: string;
  hash_anterior: string;
  hash: string;
}

export interface VerificacaoRazaoDto {
  integra: boolean;
  total: number;
  saldo_final_centavos: string;
  primeiroErroSeq?: string;
  motivo?: string;
}

export interface FechamentoItemDto {
  competencia: string;
  status: "aberto" | "fechado" | "reaberto";
  fechado_por: number | null;
  fechado_em: string | null;
  reaberto_por: number | null;
  reaberto_em: string | null;
  motivo_reabertura: string | null;
  simulacao: unknown;
}

export interface SimulacaoFechamentoDto {
  competencia: string;
  status_fechamento: string;
  pode_fechar: boolean;
  bloqueios: Array<{ codigo: string; mensagem: string; quantidade?: number }>;
  avisos: Array<{ codigo: string; mensagem: string; quantidade?: number }>;
  resumo: {
    total_cobrancas: number;
    cobrancas_pagas: number;
    cobrancas_abertas: number;
    repasses_total: number;
    repasses_transferidos: number;
    despesas_abertas: number;
    lancamentos_razao: number;
  };
}

export interface CelulaGradeDto {
  competencia: string;
  status: string;
  cobranca_id: number | null;
  valor_nominal_centavos: string | null;
  vencimento_efetivo: string | null;
  marca_manual: MarcaGrade | null;
  vigente_no_mes: boolean;
}

export interface LinhaGradeDto {
  contrato_id: number;
  contrato_codigo: string;
  imovel_id: number;
  imovel_codigo: string;
  status_contrato: string;
  inquilino_principal: string | null;
  meses: CelulaGradeDto[];
}

export interface FaixaIrrfDto {
  vigencia_inicio: string;
  faixa: number;
  limite_inferior_centavos: string;
  limite_superior_centavos: string | null;
  aliquota_pb: number;
  deducao_centavos: string;
}

export interface FeriadoDto {
  data: string;
  descricao: string;
  tipo: TipoFeriado;
}

export interface RespostaPaginada<T> {
  dados: T[];
  pagina: number;
  limite: number;
  total: number;
}

function qs(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") {
      sp.set(k, String(v));
    }
  }
  const t = sp.toString();
  return t ? `?${t}` : "";
}

export function listarCobrancasApi(filtros: {
  competencia?: string | undefined;
  status?: StatusCobranca | "" | undefined;
  contrato_id?: number | undefined;
  pagina?: number | undefined;
  limite?: number | undefined;
}) {
  return requisitarApi<RespostaPaginada<CobrancaDto>>(
    `/financeiro/cobrancas${qs({
      competencia: filtros.competencia,
      status: filtros.status || undefined,
      contrato_id: filtros.contrato_id,
      pagina: filtros.pagina ?? 1,
      limite: filtros.limite ?? 50,
    })}`,
  );
}

export function buscarCobrancaApi(id: number) {
  return requisitarApi<CobrancaDto>(`/financeiro/cobrancas/${id}`);
}

export function gerarCobrancasCompetenciaApi(competencia: string) {
  return requisitarApi<{
    competencia: string;
    criadas: number;
    existentes: number;
    total: number;
  }>(`/financeiro/competencias/${encodeURIComponent(competencia)}/gerar-cobrancas`, {
    metodo: "POST",
    corpo: {},
  });
}

export function adicionarRubricaApi(cobrancaId: number, dados: AdicionarRubricaInput) {
  return requisitarApi<CobrancaDto>(`/financeiro/cobrancas/${cobrancaId}/rubricas`, {
    metodo: "POST",
    corpo: dados,
  });
}

export function simularEncargosApi(cobrancaId: number, dataPagamento: string) {
  return requisitarApi<SimulacaoEncargosDto>(
    `/financeiro/encargos/simulacao${qs({ cobrancaId, dataPagamento })}`,
  );
}

export function registrarBaixaApi(
  cobrancaId: number,
  dados: {
    data_pagamento: string;
    valor_pago_centavos: string;
    forma: FormaPagamentoBaixa;
    observacoes?: string;
  },
) {
  return requisitarApi<{ cobranca: CobrancaDto; baixa: BaixaDto; repasses: RepasseDto[] }>(
    `/financeiro/cobrancas/${cobrancaId}/baixas`,
    { metodo: "POST", corpo: dados },
  );
}

export function estornarBaixaApi(baixaId: number, motivo: string) {
  return requisitarApi<{ estornada: boolean }>(`/financeiro/baixas/${baixaId}/estorno`, {
    metodo: "POST",
    corpo: { motivo },
  });
}

export function listarRepassesApi(filtros: {
  status?: StatusRepasse | "" | undefined;
  competencia?: string | undefined;
  pagina?: number | undefined;
  limite?: number | undefined;
}) {
  return requisitarApi<RespostaPaginada<RepasseDto>>(
    `/financeiro/repasses${qs({
      status: filtros.status || undefined,
      competencia: filtros.competencia,
      pagina: filtros.pagina ?? 1,
      limite: filtros.limite ?? 50,
    })}`,
  );
}

export function autorizarRepasseApi(id: number) {
  return requisitarApi<RepasseDto>(`/financeiro/repasses/${id}/autorizar`, {
    metodo: "POST",
    corpo: {},
  });
}

export function transferirRepasseApi(
  id: number,
  dados: { data_transferencia?: string; observacoes?: string },
) {
  return requisitarApi<RepasseDto>(`/financeiro/repasses/${id}/transferir`, {
    metodo: "POST",
    corpo: dados,
  });
}

export function listarDespesasApi(filtros: {
  status?: StatusDespesa | "" | undefined;
  competencia?: string | undefined;
  pagina?: number | undefined;
  limite?: number | undefined;
}) {
  return requisitarApi<RespostaPaginada<DespesaDto>>(
    `/financeiro/despesas${qs({
      status: filtros.status || undefined,
      competencia: filtros.competencia,
      pagina: filtros.pagina ?? 1,
      limite: filtros.limite ?? 50,
    })}`,
  );
}

export function criarDespesaApi(dados: CriarDespesaInput) {
  return requisitarApi<DespesaDto>("/financeiro/despesas", {
    metodo: "POST",
    corpo: dados,
  });
}

export function gerarDespesasRecorrentesApi(dados: CriarDespesasRecorrentesInput) {
  return requisitarApi<{ recorrencia_id: number; geradas: DespesaDto[] }>(
    "/financeiro/despesas/recorrentes",
    { metodo: "POST", corpo: dados },
  );
}

export function pagarDespesaApi(id: number, dataPagamento?: string) {
  return requisitarApi<DespesaDto>(`/financeiro/despesas/${id}/pagar`, {
    metodo: "POST",
    corpo: dataPagamento ? { data_pagamento: dataPagamento } : {},
  });
}

export function cancelarDespesaApi(id: number, motivo: string) {
  return requisitarApi<DespesaDto>(`/financeiro/despesas/${id}/cancelar`, {
    metodo: "POST",
    corpo: { motivo },
  });
}

export function obterInadimplenciaApi(dataReferencia?: string) {
  return requisitarApi<InadimplenciaRespostaDto>(
    `/financeiro/inadimplencia${qs({ data_referencia: dataReferencia })}`,
  );
}

export function executarReguaApi(dados: { competencia?: string; data_referencia?: string }) {
  return requisitarApi<{ data_referencia: string; geradas: number; status: "simulado" }>(
    "/financeiro/regua/executar",
    { metodo: "POST", corpo: dados },
  );
}

export function listarSimulacoesReguaApi(filtros: {
  etapa?: EtapaRegua | "" | undefined;
  pagina?: number | undefined;
  limite?: number | undefined;
}) {
  return requisitarApi<RespostaPaginada<SimulacaoReguaItemDto>>(
    `/financeiro/regua${qs({
      etapa: filtros.etapa || undefined,
      pagina: filtros.pagina ?? 1,
      limite: filtros.limite ?? 50,
    })}`,
  );
}

export function listarRazaoApi(filtros: {
  competencia?: string | undefined;
  tipo?: TipoRazao | "" | undefined;
  pagina?: number | undefined;
  limite?: number | undefined;
}) {
  return requisitarApi<RespostaPaginada<RegistroRazaoDto> & { saldo_atual_centavos: string }>(
    `/financeiro/razao${qs({
      competencia: filtros.competencia,
      tipo: filtros.tipo || undefined,
      pagina: filtros.pagina ?? 1,
      limite: filtros.limite ?? 50,
    })}`,
  );
}

export function verificarRazaoApi() {
  return requisitarApi<VerificacaoRazaoDto>("/financeiro/razao/verificacao");
}

export function listarFechamentosApi() {
  return requisitarApi<{ dados: FechamentoItemDto[] }>("/financeiro/fechamentos");
}

export function simularFechamentoApi(competencia: string) {
  return requisitarApi<SimulacaoFechamentoDto>(
    `/financeiro/fechamentos/${encodeURIComponent(competencia)}/simulacao`,
  );
}

export function fecharCompetenciaApi(competencia: string, justificativa?: string) {
  return requisitarApi<{ competencia: string; status: string; simulacao: SimulacaoFechamentoDto }>(
    `/financeiro/fechamentos/${encodeURIComponent(competencia)}/fechar`,
    { metodo: "POST", corpo: justificativa ? { justificativa } : {} },
  );
}

export function reabrirCompetenciaApi(competencia: string, motivo: string) {
  return requisitarApi<{ competencia: string; status: string }>(
    `/financeiro/fechamentos/${encodeURIComponent(competencia)}/reabrir`,
    { metodo: "POST", corpo: { motivo } },
  );
}

export function obterGradeMensalApi(ano: number) {
  return requisitarApi<{ ano: number; linhas: LinhaGradeDto[] }>(`/financeiro/grade${qs({ ano })}`);
}

export function salvarMarcaGradeApi(dados: {
  contrato_id: number;
  competencia: string;
  marca: MarcaGrade | null;
  observacao?: string;
}) {
  return requisitarApi<unknown>("/financeiro/grade/marcas", {
    metodo: "PUT",
    corpo: dados,
  });
}

export function listarIrrfApi(vigenciaInicio?: string) {
  return requisitarApi<{
    aviso_validacao: string;
    vigencias: string[];
    dados: FaixaIrrfDto[];
  }>(`/financeiro/irrf-faixas${qs({ vigencia_inicio: vigenciaInicio })}`);
}

export function criarVigenciaIrrfApi(dados: CriarVigenciaIrrfInput) {
  return requisitarApi<{ vigencia_inicio: string; faixas: FaixaIrrfDto[] }>(
    "/financeiro/irrf-faixas",
    { metodo: "PUT", corpo: dados },
  );
}

export function listarFeriadosApi(ano?: number) {
  return requisitarApi<{ ano: number | null; dados: FeriadoDto[]; total: number }>(
    `/financeiro/feriados${qs({ ano })}`,
  );
}

export function atualizarFeriadosApi(dados: AtualizarFeriadosInput) {
  return requisitarApi<{ ano: number | null; dados: FeriadoDto[]; total: number }>(
    "/financeiro/feriados",
    { metodo: "PUT", corpo: dados },
  );
}
