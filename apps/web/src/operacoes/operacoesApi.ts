import type {
  ConcessionariaTitularidade,
  EstadoItemVistoria,
  EstadoManutencao,
  EstadoSeguro,
  EstadoTrocaTitularidade,
  EstadoVistoria,
  PrioridadeManutencao,
  ResponsavelCustoManutencao,
  TipoTributoImovel,
  TipoVistoria,
} from "@pinciara/shared";
import { requisitarApi } from "../api/cliente.js";

export interface OrcamentoManutencaoDto {
  id: number;
  manutencao_id: number;
  fornecedor_pessoa_id: number;
  fornecedor_nome: string;
  valor_centavos: string;
  descricao: string | null;
  aprovado: boolean;
  aprovado_por: "sistema" | "proprietario" | null;
  justificativa: string | null;
  aprovado_em: string | null;
  criado_em: string;
}

export interface ManutencaoDto {
  id: number;
  codigo: string;
  imovel_id: number;
  imovel_codigo: string;
  contrato_id: number | null;
  categoria: string;
  descricao: string;
  prioridade: PrioridadeManutencao;
  responsavel_custo: ResponsavelCustoManutencao;
  estado: EstadoManutencao;
  teto_aplicado_centavos: string;
  prestador_id: number | null;
  prestador_nome: string | null;
  despesa_id: number | null;
  cobranca_id: number | null;
  recorrente: boolean;
  observacoes: string | null;
  orcamentos: OrcamentoManutencaoDto[];
  versao: number;
  criado_em: string;
}

export interface VistoriaItemDto {
  id: number;
  vistoria_id: number;
  comodo: string;
  item: string;
  estado: EstadoItemVistoria;
  observacao: string | null;
}

export interface VistoriaDto {
  id: number;
  codigo: string;
  imovel_id: number;
  imovel_codigo: string;
  contrato_id: number | null;
  tipo: TipoVistoria;
  data: string;
  laudo_emitido_em: string | null;
  prazo_contestacao_ate: string | null;
  estado: EstadoVistoria;
  contestacao_texto: string | null;
  contestada_em: string | null;
  observacoes: string | null;
  itens: VistoriaItemDto[];
  versao: number;
}

export interface ComparacaoVistoriaItemDto {
  comodo: string;
  item: string;
  estado_entrada: EstadoItemVistoria | null;
  estado_saida: EstadoItemVistoria | null;
  observacao_saida: string | null;
}

export interface ComparacaoVistoriasDto {
  entrada_id: number;
  saida_id: number;
  imovel_id: number;
  degradacoes: ComparacaoVistoriaItemDto[];
  faltantes: ComparacaoVistoriaItemDto[];
  sem_alteracao: ComparacaoVistoriaItemDto[];
  novos: ComparacaoVistoriaItemDto[];
}

export interface SeguroDto {
  id: number;
  codigo: string;
  imovel_id: number;
  imovel_codigo: string;
  contrato_id: number | null;
  seguradora: string;
  apolice: string;
  vigencia_inicio: string;
  vigencia_fim: string;
  cobertura_centavos: string;
  premio_centavos: string;
  estado: EstadoSeguro;
  sinistros?: Array<{
    id: number;
    numero: string;
    data_ocorrencia: string;
    descricao: string;
    valor_reclamado_centavos: string;
    estado: string;
  }>;
  versao: number;
}

export interface TributoDto {
  id: number;
  imovel_id: number;
  imovel_codigo: string;
  tipo: TipoTributoImovel;
  exercicio: number;
  numero_cota: number;
  competencia: string;
  valor_centavos: string;
  vencimento: string;
  pago_em: string | null;
}

export interface TrocaTitularidadeDto {
  id: number;
  imovel_id: number;
  imovel_codigo: string;
  contrato_id: number;
  concessionaria: ConcessionariaTitularidade;
  protocolo: string | null;
  estado: EstadoTrocaTitularidade;
  justificativa: string | null;
  observacoes: string | null;
}

export function contagemDiasPara(dataIso: string | null): number | null {
  if (!dataIso) {
    return null;
  }
  const alvo = Date.parse(`${dataIso}T23:59:59`);
  const diff = alvo - Date.now();
  if (!Number.isFinite(diff) || diff < 0) {
    return -1;
  }
  return Math.floor(diff / 86_400_000);
}

export function listarManutencoesApi() {
  return requisitarApi<{ dados: ManutencaoDto[]; total: number }>("/manutencoes?limite=100");
}

export function buscarManutencaoApi(id: number) {
  return requisitarApi<ManutencaoDto>(`/manutencoes/${id}`);
}

export function criarManutencaoApi(dados: {
  imovel_id: number;
  contrato_id?: number | null;
  categoria: string;
  descricao: string;
  prioridade: PrioridadeManutencao;
  responsavel_custo: ResponsavelCustoManutencao;
}) {
  return requisitarApi<ManutencaoDto>("/manutencoes", { metodo: "POST", corpo: dados });
}

export function adicionarOrcamentoApi(
  id: number,
  dados: { fornecedor_pessoa_id: number; valor_centavos: string; descricao?: string },
) {
  return requisitarApi<ManutencaoDto>(`/manutencoes/${id}/orcamentos`, {
    metodo: "POST",
    corpo: dados,
  });
}

export function aprovarManutencaoApi(id: number, justificativa: string) {
  return requisitarApi<ManutencaoDto>(`/manutencoes/${id}/aprovacao`, {
    metodo: "POST",
    corpo: { justificativa },
  });
}

export function iniciarManutencaoApi(id: number) {
  return requisitarApi<ManutencaoDto>(`/manutencoes/${id}/iniciar`, { metodo: "POST", corpo: {} });
}

export function concluirManutencaoApi(id: number) {
  return requisitarApi<ManutencaoDto>(`/manutencoes/${id}/concluir`, {
    metodo: "POST",
    corpo: {},
  });
}

export function listarVistoriasApi() {
  return requisitarApi<{ dados: VistoriaDto[]; total: number }>("/vistorias?limite=100");
}

export function buscarVistoriaApi(id: number) {
  return requisitarApi<VistoriaDto>(`/vistorias/${id}`);
}

export function criarVistoriaApi(dados: {
  imovel_id: number;
  contrato_id?: number | null;
  tipo: TipoVistoria;
  data: string;
  observacoes?: string | null;
}) {
  return requisitarApi<VistoriaDto>("/vistorias", { metodo: "POST", corpo: dados });
}

export function adicionarItemVistoriaApi(
  id: number,
  item: { comodo: string; item: string; estado: EstadoItemVistoria; observacao?: string },
) {
  return requisitarApi<VistoriaDto>(`/vistorias/${id}/itens`, { metodo: "POST", corpo: item });
}

export function emitirVistoriaApi(id: number) {
  return requisitarApi<VistoriaDto>(`/vistorias/${id}/emitir`, { metodo: "POST", corpo: {} });
}

export function contestarVistoriaApi(id: number, texto: string) {
  return requisitarApi<VistoriaDto>(`/vistorias/${id}/contestacoes`, {
    metodo: "POST",
    corpo: { texto },
  });
}

export function compararVistoriasApi(entrada: number, saida: number) {
  return requisitarApi<ComparacaoVistoriasDto>(
    `/vistorias/comparar?entrada=${entrada}&saida=${saida}`,
  );
}

export function listarSegurosApi() {
  return requisitarApi<{ dados: SeguroDto[]; total: number }>("/seguros?limite=100");
}

export function listarSegurosAVencerApi(dias = 30) {
  return requisitarApi<{ dados: SeguroDto[] }>(`/seguros/a-vencer?dias=${dias}`);
}

export function criarSeguroApi(dados: {
  imovel_id: number;
  contrato_id?: number | null;
  seguradora: string;
  apolice: string;
  vigencia_inicio: string;
  vigencia_fim: string;
  cobertura_centavos: string;
  premio_centavos: string;
}) {
  return requisitarApi<SeguroDto>("/seguros", { metodo: "POST", corpo: dados });
}

export function registrarSinistroApi(
  id: number,
  dados: { data_ocorrencia: string; descricao: string; valor_reclamado_centavos: string },
) {
  return requisitarApi<SeguroDto>(`/seguros/${id}/sinistros`, { metodo: "POST", corpo: dados });
}

export function listarTributosApi() {
  return requisitarApi<{ dados: TributoDto[]; total: number }>("/tributos?limite=100");
}

export function criarTributoApi(dados: {
  imovel_id: number;
  tipo: TipoTributoImovel;
  exercicio: number;
  vencimento: string;
  valor_centavos: string;
}) {
  return requisitarApi<TributoDto>("/tributos", { metodo: "POST", corpo: dados });
}

export function criarIptuParceladoApi(dados: {
  imovel_id: number;
  exercicio: number;
  valor_total_centavos: string;
  quantidade_cotas: number;
  competencia_inicial: string;
  dia_vencimento: number;
}) {
  return requisitarApi<TributoDto[]>("/tributos/iptu-parcelado", { metodo: "POST", corpo: dados });
}

export async function baixarCsvTributosApi(): Promise<void> {
  const resp = await fetch("/api/v1/tributos/relatorio.csv", { credentials: "include" });
  if (!resp.ok) {
    throw new Error("Não foi possível baixar o relatório CSV.");
  }
  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "tributos.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function listarTrocasApi() {
  return requisitarApi<{ dados: TrocaTitularidadeDto[]; total: number }>(
    "/trocas-titularidade?limite=100",
  );
}

export function criarTrocaApi(dados: {
  imovel_id: number;
  contrato_id: number;
  concessionaria: ConcessionariaTitularidade;
  protocolo?: string | null;
}) {
  return requisitarApi<TrocaTitularidadeDto>("/trocas-titularidade", {
    metodo: "POST",
    corpo: dados,
  });
}

export function alterarStatusTrocaApi(
  id: number,
  dados: { estado: EstadoTrocaTitularidade; protocolo?: string; justificativa?: string },
) {
  return requisitarApi<TrocaTitularidadeDto>(`/trocas-titularidade/${id}/status`, {
    metodo: "PATCH",
    corpo: dados,
  });
}
