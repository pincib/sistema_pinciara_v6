import type {
  CanalInteracaoLead,
  DirecaoInteracaoLead,
  EtapaFunil,
  EtapaReativacaoFunil,
  LeadImovelInput,
  MotivoPerdaLead,
  NivelInteresseImovel,
  StatusFollowUpLead,
  StatusSlaLead,
  TipoFollowUpLead,
  TipoRegistroLead,
} from "@pinciara/shared";
import { type RespostaSessao, requisitarApi, temPermissaoSessao } from "../api/cliente.js";
import type { PessoaDto } from "../cadastros/cadastrosApi.js";

export interface LeadImovelDto {
  imovel_id: number;
  imovel_codigo: string;
  imovel_endereco: string;
  prioridade: number;
  interesse: NivelInteresseImovel;
}

export interface LeadHistoricoEtapaDto {
  id: number;
  de_etapa: EtapaFunil;
  para_etapa: EtapaFunil;
  motivo: string | null;
  usuario_id: number | null;
  criado_em: string;
}

export interface LeadInteracaoDto {
  id: number;
  lead_id: number;
  canal: CanalInteracaoLead;
  direcao: DirecaoInteracaoLead;
  resultado: string;
  realizada_em: string;
  usuario_id: number | null;
  criado_em: string;
}

export interface LeadFollowUpDto {
  id: number;
  lead_id: number;
  tipo: TipoFollowUpLead;
  data_agendada: string;
  observacao: string | null;
  status: StatusFollowUpLead;
  usuario_id: number | null;
  concluido_em: string | null;
  criado_em: string;
}

export interface LeadReatribuicaoDto {
  id: number;
  lead_id: number;
  de_corretor_id: number | null;
  para_corretor_id: number;
  de_usuario_id: number | null;
  para_usuario_id: number | null;
  motivo: string;
  origem: "manual" | "sla";
  autor_usuario_id: number | null;
  criado_em: string;
}

export interface LeadDto {
  id: number;
  codigo: string;
  tipo_registro: TipoRegistroLead;
  nome: string;
  telefone: string | null;
  email: string | null;
  portal_origem_id: number | null;
  portal_origem_nome: string | null;
  corretor_id: number | null;
  corretor_nome: string | null;
  etapa: EtapaFunil;
  motivo_perda: MotivoPerdaLead | null;
  motivo_detalhe: string | null;
  status_sla: StatusSlaLead;
  data_limite_sla: string | null;
  data_primeiro_contato: string | null;
  orcamento_centavos: string | null;
  preferencias: string | null;
  campos: Record<string, unknown>;
  imovel_principal_id: number | null;
  imoveis: LeadImovelDto[];
  historico_etapas: LeadHistoricoEtapaDto[];
  interacoes: LeadInteracaoDto[];
  follow_ups: LeadFollowUpDto[];
  reatribuicoes: LeadReatribuicaoDto[];
  versao: number;
  criado_por: number | null;
  inquilino_pessoa_id: number | null;
  criado_em: string;
  atualizado_em: string;
  deletado_em: string | null;
}

export interface ContatoInvalidoDto {
  id: number;
  codigo: string;
  tipo_registro: TipoRegistroLead;
  nome: string;
  telefone: string | null;
  email: string | null;
  portal_origem_id: number | null;
  corretor_id: number | null;
  etapa: EtapaFunil;
  versao: number;
  qtd_imoveis: number;
  motivos_invalidos: string[];
  criado_em: string;
}

export interface EstadoRodizioDto {
  regra: {
    criterio: string;
    desempate: string;
    horas_primeiro_contato: number;
  };
  fila: Array<{
    corretor_id: number;
    nome: string;
    carga_aberta: number;
    usuario_id: number | null;
  }>;
  inativos: Array<{ corretor_id: number; nome: string; motivo: string }>;
  aguardando_primeiro_contato: Array<{
    lead_id: number;
    codigo: string;
    nome: string;
    corretor_id: number | null;
    status_sla: StatusSlaLead;
    data_limite_sla: string | null;
  }>;
}

export interface ModeloMensagemDto {
  id: number;
  chave: string;
  titulo: string;
  texto_original: string;
  texto: string;
  versao: number;
  atualizado_em: string;
}

export function formatarPrazoSla(statusSla: StatusSlaLead, dataLimiteSla: string | null): string {
  if (statusSla === "cumprido") {
    return "1º contato cumprido";
  }
  if (statusSla === "estourado") {
    return "SLA estourado";
  }
  if (!dataLimiteSla) {
    return "SLA pendente";
  }
  const diffMs = Date.parse(dataLimiteSla) - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return "SLA vencido (aguardando rodízio)";
  }
  const mins = Math.max(1, Math.ceil(diffMs / 60_000));
  return `${mins} min restante(s)`;
}

export function podeEditarLead(
  sessao: RespostaSessao,
  leadCorretorId: number | null,
  corretores: readonly PessoaDto[],
): boolean {
  if (!temPermissaoSessao(sessao, "comercial", "escrever")) {
    return false;
  }
  if (temPermissaoSessao(sessao, "comercial", "gerenciar")) {
    return true;
  }
  if (leadCorretorId === null) {
    return true;
  }
  const meuCorretorIds = corretores
    .filter((c) => c.dados_corretor?.usuario_id === sessao.usuario.id)
    .map((c) => c.id);
  return meuCorretorIds.includes(leadCorretorId);
}

const MAX_PAGINAS_LEADS = 100;

// Kanban: busca todos os leads completos, página a página (a API limita 100 por página).
export async function listarLeadsApi(filtros?: { q?: string; corretor_id?: number }) {
  type Pagina = {
    dados: LeadDto[];
    total: number;
    metricas: { total_leads: number; por_etapa: Record<EtapaFunil, number> };
  };
  const sp = new URLSearchParams({ limite: "100", tipo_registro: "lead" });
  if (filtros?.q) {
    sp.set("q", filtros.q);
  }
  if (filtros?.corretor_id) {
    sp.set("corretor_id", String(filtros.corretor_id));
  }
  let primeira: Pagina | null = null;
  const dados: LeadDto[] = [];
  for (let pagina = 1; pagina <= MAX_PAGINAS_LEADS; pagina++) {
    sp.set("pagina", String(pagina));
    const res = await requisitarApi<Pagina>(`/leads?${sp.toString()}`);
    primeira ??= res;
    dados.push(...res.dados);
    if (res.dados.length < 100 || dados.length >= res.total) {
      break;
    }
  }
  if (!primeira) {
    throw new Error("Falha ao carregar leads");
  }
  return { ...primeira, dados };
}

export function buscarLeadApi(id: number) {
  return requisitarApi<LeadDto>(`/leads/${id}`);
}

export function criarLeadApi(dados: {
  nome: string;
  telefone?: string | null;
  email?: string | null;
  portal_origem_id?: number | null;
  corretor_id?: number | null;
  orcamento_centavos?: string | null;
  preferencias?: string | null;
  imoveis: LeadImovelInput[];
}) {
  return requisitarApi<LeadDto>("/leads", { metodo: "POST", corpo: dados });
}

export function atualizarLeadApi(
  id: number,
  dados: {
    versao: number;
    nome?: string;
    telefone?: string | null;
    email?: string | null;
    portal_origem_id?: number | null;
    orcamento_centavos?: string | null;
    preferencias?: string | null;
    imoveis?: LeadImovelInput[];
  },
) {
  return requisitarApi<LeadDto>(`/leads/${id}`, { metodo: "PATCH", corpo: dados });
}

export function alterarEtapaLeadApi(id: number, para: EtapaFunil, versao: number) {
  return requisitarApi<LeadDto>(`/leads/${id}/etapa`, {
    metodo: "POST",
    corpo: { para, versao },
  });
}

export function perderLeadApi(
  id: number,
  dados: { versao?: number; motivo: MotivoPerdaLead; detalhe: string },
) {
  return requisitarApi<LeadDto>(`/leads/${id}/perder`, { metodo: "POST", corpo: dados });
}

export function reativarLeadApi(
  id: number,
  dados: { versao?: number; para: EtapaReativacaoFunil },
) {
  return requisitarApi<LeadDto>(`/leads/${id}/reativar`, { metodo: "POST", corpo: dados });
}

export function corrigirLeadApi(
  id: number,
  dados: {
    versao?: number;
    nome?: string;
    telefone?: string | null;
    email?: string | null;
    portal_origem_id?: number | null;
    imoveis?: LeadImovelInput[];
  },
) {
  return requisitarApi<LeadDto>(`/leads/${id}/corrigir`, { metodo: "POST", corpo: dados });
}

export function registrarInteracaoLeadApi(
  id: number,
  dados: { canal: CanalInteracaoLead; direcao: DirecaoInteracaoLead; resultado: string },
) {
  return requisitarApi<{ interacao: LeadInteracaoDto; lead: LeadDto }>(`/leads/${id}/interacoes`, {
    metodo: "POST",
    corpo: dados,
  });
}

export function criarFollowUpLeadApi(
  id: number,
  dados: { tipo: TipoFollowUpLead; data_agendada: string; observacao?: string },
) {
  return requisitarApi<{ followup: LeadFollowUpDto; duplicado?: boolean }>(
    `/leads/${id}/follow-ups`,
    { metodo: "POST", corpo: dados },
  );
}

export function alterarStatusFollowUpApi(id: number, acao: "concluir" | "cancelar") {
  return requisitarApi<LeadFollowUpDto>(`/follow-ups/${id}/${acao}`, {
    metodo: "POST",
    corpo: {},
  });
}

export function reatribuirLeadApi(
  id: number,
  dados: { corretorId: number; motivo: string; versao?: number },
) {
  return requisitarApi<LeadDto>(`/leads/${id}/reatribuir`, { metodo: "POST", corpo: dados });
}

export interface ImovelSugeridoDto {
  imovel_id: number;
  codigo: string;
  endereco: string;
  tipo_imovel: string;
  bairro: string | null;
  quartos: number | null;
  metragem_m2: string | null;
  vagas: number;
  motivo: string;
}

export function sugerirImoveisSemelhantesApi(leadId: number) {
  return requisitarApi<{ sugestoes: ImovelSugeridoDto[]; via_ia: boolean }>(
    `/leads/${leadId}/imoveis-semelhantes`,
  );
}

export interface LeadInteressadoDto {
  lead_id: number;
  codigo: string;
  nome: string;
  etapa: string;
  motivo_perda: string | null;
  motivo: string;
}

export function listarLeadsInteressadosApi(imovelId: number) {
  return requisitarApi<{ leads: LeadInteressadoDto[]; via_ia: boolean; apto: boolean }>(
    `/leads/por-imovel/${imovelId}`,
  );
}

export function notificarOportunidadeApi(leadId: number, imovelId: number) {
  return requisitarApi<{ criado: boolean }>(`/leads/${leadId}/notificar-oportunidade`, {
    metodo: "POST",
    corpo: { imovel_id: imovelId },
  });
}

export function gerarWhatsappLeadApi(
  id: number,
  params?: { ddd?: string; ddi?: string; texto?: string },
) {
  const sp = new URLSearchParams();
  if (params?.texto) {
    sp.set("texto", params.texto);
  }
  if (params?.ddd) {
    sp.set("ddd", params.ddd);
  }
  if (params?.ddi) {
    sp.set("ddi", params.ddi);
  }
  const q = sp.toString();
  return requisitarApi<{
    telefone_wa: string;
    mensagem: string;
    url: string;
    modelo_versao: number;
  }>(`/leads/${id}/whatsapp${q ? `?${q}` : ""}`);
}

export function registrarWhatsappLeadApi(id: number, resultado?: string) {
  return requisitarApi<{
    interacao: LeadInteracaoDto;
    sugestao_followup: { tipo: TipoFollowUpLead; data_agendada: string; observacao: string };
  }>(`/leads/${id}/whatsapp/registro`, {
    metodo: "POST",
    corpo: resultado ? { resultado } : {},
  });
}

export function listarContatosInvalidosApi() {
  return requisitarApi<{ dados: ContatoInvalidoDto[]; total: number }>(
    "/comercial/contatos-invalidos",
  );
}

export function obterRodizioApi() {
  return requisitarApi<EstadoRodizioDto>("/comercial/rodizio");
}

export function processarSlaApi() {
  return requisitarApi<{ processados: number; reatribuidos: number; sem_alternativa: number }>(
    "/comercial/sla/processar",
    { metodo: "POST", corpo: {} },
  );
}

export function obterModeloFollowUpApi() {
  return requisitarApi<ModeloMensagemDto>("/comercial/modelos/followup");
}

export function atualizarModeloFollowUpApi(dados: {
  texto?: string;
  restaurar_original?: boolean;
}) {
  return requisitarApi<ModeloMensagemDto>("/comercial/modelos/followup", {
    metodo: "PUT",
    corpo: dados,
  });
}
