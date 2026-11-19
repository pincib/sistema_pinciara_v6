import type {
  AplicarReajusteInput,
  AtualizarModeloContratoInput,
  CriarAditivoInput,
  CriarContratoInput,
  CriarGarantiaInput,
  CriarIndiceEconomicoInput,
  IndiceReajuste,
  RescindirContratoInput,
  StatusContrato,
  StatusGarantia,
  TipoEventoContrato,
  TipoGarantia,
  TipoLocacao,
} from "@pinciara/shared";
import { requisitarApi } from "../api/cliente.js";

export interface InquilinoCotaDto {
  pessoa_id: number;
  codigo: string;
  nome: string;
  cota_pb: number;
  ativo: boolean;
}

export interface ContratoDto {
  id: number;
  codigo: string;
  imovel_id: number;
  imovel_codigo: string;
  imovel_endereco: string;
  fiador_id: number | null;
  status: StatusContrato;
  tipo_locacao: TipoLocacao;
  inicio: string;
  fim: string;
  data_base: string;
  dia_vencimento: number;
  aluguel_centavos: string;
  taxa_adm_pb: number;
  indice_reajuste: IndiceReajuste;
  multa_rescisao_meses: number;
  multa_rescisao_centavos: string | null;
  observacoes: string | null;
  campos: Record<string, unknown>;
  ativado_em: string | null;
  encerrado_em: string | null;
  versao: number;
  criado_em: string;
  atualizado_em: string;
  deletado_em: string | null;
  inquilinos: InquilinoCotaDto[];
}

export interface ContratoAReajustarDto {
  contrato_id: number;
  contrato_codigo: string;
  imovel_codigo: string;
  status: string;
  data_base: string;
  proximo_aniversario: string;
  indice_reajuste: string;
  aluguel_atual_centavos: string;
}

export interface IndiceEconomicoDto {
  id: number;
  indice: IndiceReajuste;
  competencia: string;
  variacao_pb: number;
  acumulado_12m_pb: number | null;
  criado_em: string;
}

export interface GarantiaDto {
  id: number;
  contrato_id: number;
  tipo: TipoGarantia;
  status: StatusGarantia;
  fiador_pessoa_id: number | null;
  fiador_nome: string | null;
  valor_centavos: string | null;
  apolice_ou_titulo: string | null;
  seguradora: string | null;
  observacoes: string | null;
  aviso_regra: string | null;
  versao: number;
}

export interface PendenciaGarantiaDto {
  contrato_id: number;
  contrato_codigo: string;
  contrato_status: string;
  imovel_id: number;
  imovel_codigo: string;
  garantia_id: number | null;
  garantia_tipo: TipoGarantia | null;
  garantia_status: StatusGarantia | null;
  motivo: string;
}

export interface ContratoEventoDto {
  id: string;
  contrato_id: number;
  tipo: TipoEventoContrato;
  data_evento: string;
  payload: Record<string, unknown>;
  criado_em: string;
}

export interface ReajusteDto {
  id: number;
  contrato_id: number;
  competencia: string;
  indice: IndiceReajuste;
  variacao_aplicada_pb?: number;
  aluguel_reajustado_centavos: string;
}

export interface SimulacaoRescisaoDto {
  data_rescisao: string;
  fim_inclusivo: true;
  dias_do_contrato: number;
  dias_cumpridos: number;
  dias_que_faltam: number;
  multa_integral_centavos: string;
  multa_proporcional_centavos: string;
}

export interface ModeloContratoDto {
  id: number;
  codigo: string;
  titulo: string;
  texto: string;
  versao_atual: number;
  atualizado_em: string;
}

export async function listarContratosApi(filtros: {
  q?: string | undefined;
  status?: StatusContrato | undefined;
}): Promise<{ dados: ContratoDto[]; total: number }> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(filtros)) {
    if (v !== undefined && v !== "") {
      qs.set(k, String(v));
    }
  }
  const suf = qs.toString() ? `?${qs.toString()}` : "";
  return requisitarApi(`/contratos${suf}`);
}

export async function buscarContratoApi(id: number): Promise<ContratoDto> {
  return requisitarApi(`/contratos/${id}`);
}

export async function criarContratoApi(corpo: CriarContratoInput): Promise<ContratoDto> {
  return requisitarApi("/contratos", { metodo: "POST", corpo });
}

export async function ativarContratoApi(id: number): Promise<ContratoDto> {
  return requisitarApi(`/contratos/${id}/ativar`, { metodo: "POST" });
}

export async function listarAReajustarApi(horizonte = 60): Promise<{
  referencia: string;
  horizonte: number;
  dados: ContratoAReajustarDto[];
  total: number;
}> {
  return requisitarApi(`/contratos/a-reajustar?horizonte=${horizonte}`);
}

export async function listarIndicesEconomicosApi(): Promise<IndiceEconomicoDto[]> {
  const r = await requisitarApi<{ dados: IndiceEconomicoDto[] }>("/indices-economicos");
  return r.dados ?? [];
}

export async function criarIndiceEconomicoApi(
  corpo: CriarIndiceEconomicoInput,
): Promise<IndiceEconomicoDto> {
  return requisitarApi("/indices-economicos", { metodo: "POST", corpo });
}

export async function listarPendenciasGarantiaApi(): Promise<PendenciaGarantiaDto[]> {
  const r = await requisitarApi<{ dados: PendenciaGarantiaDto[] }>("/garantias/pendencias");
  return r.dados ?? [];
}

export async function adicionarGarantiaApi(
  contratoId: number,
  corpo: CriarGarantiaInput,
): Promise<GarantiaDto> {
  return requisitarApi(`/contratos/${contratoId}/garantias`, { metodo: "POST", corpo });
}

export async function aplicarReajusteContratoApi(
  contratoId: number,
  corpo: AplicarReajusteInput,
): Promise<ReajusteDto> {
  return requisitarApi(`/contratos/${contratoId}/reajustes`, { metodo: "POST", corpo });
}

export async function listarLinhaTempoContratoApi(
  contratoId: number,
): Promise<ContratoEventoDto[]> {
  const r = await requisitarApi<{ dados: ContratoEventoDto[] }>(
    `/contratos/${contratoId}/linha-do-tempo`,
  );
  return r.dados ?? [];
}

export async function registrarAditivoContratoApi(
  contratoId: number,
  corpo: CriarAditivoInput,
): Promise<{ contrato: ContratoDto; evento: ContratoEventoDto }> {
  return requisitarApi(`/contratos/${contratoId}/aditivos`, { metodo: "POST", corpo });
}

export async function simularRescisaoContratoApi(
  contratoId: number,
  dataRescisao: string,
): Promise<SimulacaoRescisaoDto> {
  return requisitarApi(`/contratos/${contratoId}/rescisao/simulacao`, {
    metodo: "POST",
    corpo: { data_rescisao: dataRescisao },
  });
}

export async function rescindirContratoApi(
  contratoId: number,
  corpo: RescindirContratoInput,
): Promise<unknown> {
  return requisitarApi(`/contratos/${contratoId}/rescisao`, { metodo: "POST", corpo });
}

export async function listarModelosContratoApi(): Promise<ModeloContratoDto[]> {
  const r = await requisitarApi<{ dados: ModeloContratoDto[] }>("/modelos-contrato");
  return r.dados ?? [];
}

export async function atualizarModeloContratoApi(
  id: number,
  corpo: AtualizarModeloContratoInput,
): Promise<ModeloContratoDto> {
  return requisitarApi(`/modelos-contrato/${id}`, { metodo: "PUT", corpo });
}
