import type {
  ColunaTabelaLivreInput,
  EscopoAgenda,
  EstadoNota,
  PrioridadeCardKanban,
  RegraColunaKanban,
  RegraRecorrenciaAgenda,
  TipoQuadroKanban,
  VisibilidadeAgenda,
} from "@pinciara/shared";
import { baixarArquivoApi, requisitarApi } from "../api/cliente.js";

export interface KanbanChecklistDto {
  id: number;
  card_id: number;
  texto: string;
  feito: boolean;
  posicao: string;
}

export interface KanbanCardDto {
  id: number;
  quadro_id: number;
  coluna_id: number;
  titulo: string;
  descricao: string | null;
  responsavel_id: number | null;
  prazo: string | null;
  prioridade: PrioridadeCardKanban;
  imovel_id: number | null;
  lead_id: number | null;
  motivo_perda: string | null;
  posicao: string;
  versao: number;
  checklist: KanbanChecklistDto[];
}

export interface KanbanColunaDto {
  id: number;
  quadro_id: number;
  nome: string;
  posicao: string;
  regra: RegraColunaKanban | null;
  cards: KanbanCardDto[];
}

export interface KanbanQuadroDto {
  id: number;
  nome: string;
  tipo: TipoQuadroKanban;
  imovel_id: number | null;
  colunas: KanbanColunaDto[];
}

export interface AgendaEventoDto {
  id: number;
  usuario_id: number;
  titulo: string;
  descricao: string | null;
  inicio: string;
  fim: string;
  dia_inteiro: boolean;
  visibilidade: VisibilidadeAgenda;
  visivel_perfis: string[];
  participante_ids: number[];
  imovel_id: number | null;
  lead_id: number | null;
  regra_recorrencia: RegraRecorrenciaAgenda | null;
  recorrencia_n: number | null;
  serie_id: string | null;
  origem: string;
}

export interface NotaDto {
  id: number;
  parent_id: number | null;
  titulo: string;
  conteudo: Record<string, unknown>;
  favorita: boolean;
  estado: EstadoNota;
  imovel_id: number | null;
  lead_id: number | null;
  pessoa_id: number | null;
  versao: number;
  posicao: string;
}

export interface NotaArvoreDto extends NotaDto {
  filhos: NotaArvoreDto[];
}

export interface NotaVersaoDto {
  id: number;
  nota_id: number;
  versao: number;
  titulo: string;
  conteudo: Record<string, unknown>;
  criado_em: string;
}

export interface TabelaLivreDto {
  id: number;
  nome: string;
  esquema: ColunaTabelaLivreInput[];
  colunas_ativas: ColunaTabelaLivreInput[];
  colunas_removidas: ColunaTabelaLivreInput[];
  imovel_id: number | null;
}

export interface TabelaLivreLinhaDto {
  id: number;
  tabela_id: number;
  dados: Record<string, unknown>;
  versao: number;
}

export interface ObservacaoProdutividadeDto {
  id: number;
  card_id: number | null;
  evento_id: number | null;
  autor_id: number;
  autor_nome: string;
  texto: string;
  criado_em: string;
}

export function listarQuadrosApi() {
  return requisitarApi<{ dados: Array<{ id: number; nome: string; tipo: TipoQuadroKanban }> }>(
    "/kanban/quadros",
  );
}

export function buscarQuadroApi(id: number) {
  return requisitarApi<KanbanQuadroDto>(`/kanban/quadros/${id}`);
}

export function criarQuadroApi(dados: { nome: string; tipo?: TipoQuadroKanban }) {
  return requisitarApi<KanbanQuadroDto>("/kanban/quadros", { metodo: "POST", corpo: dados });
}

export function atualizarQuadroApi(id: number, dados: { nome?: string; tipo?: TipoQuadroKanban }) {
  return requisitarApi<KanbanQuadroDto>(`/kanban/quadros/${id}`, {
    metodo: "PATCH",
    corpo: dados,
  });
}

export function removerQuadroApi(id: number) {
  return requisitarApi<void>(`/kanban/quadros/${id}`, { metodo: "DELETE" });
}

export function removerCardKanbanApi(cardId: number) {
  return requisitarApi<void>(`/kanban/cards/${cardId}`, { metodo: "DELETE" });
}

export function criarColunaKanbanApi(
  quadroId: number,
  dados: { nome: string; regra?: RegraColunaKanban | null },
) {
  return requisitarApi<KanbanColunaDto>(`/kanban/quadros/${quadroId}/colunas`, {
    metodo: "POST",
    corpo: dados,
  });
}

export function criarCardKanbanApi(
  quadroId: number,
  dados: {
    coluna_id: number;
    titulo: string;
    prazo?: string | null;
    prioridade?: PrioridadeCardKanban;
    lead_id?: number | null;
    imovel_id?: number | null;
  },
) {
  return requisitarApi<KanbanCardDto>(`/kanban/quadros/${quadroId}/cards`, {
    metodo: "POST",
    corpo: dados,
  });
}

export function moverCardKanbanApi(
  cardId: number,
  dados: { colunaId: number; versao: number; motivo?: string },
) {
  return requisitarApi<KanbanCardDto>(`/kanban/cards/${cardId}/mover`, {
    metodo: "POST",
    corpo: dados,
  });
}

export function adicionarChecklistCardApi(cardId: number, texto: string) {
  return requisitarApi<KanbanChecklistDto>(`/kanban/cards/${cardId}/checklist`, {
    metodo: "POST",
    corpo: { texto },
  });
}

export function atualizarChecklistCardApi(itemId: number, feito: boolean) {
  return requisitarApi<KanbanChecklistDto>(`/kanban/checklist/${itemId}`, {
    metodo: "PATCH",
    corpo: { feito },
  });
}

export interface KanbanCardPrazoDto {
  id: number;
  quadro_id: number;
  quadro_nome: string;
  titulo: string;
  prazo: string;
  prioridade: PrioridadeCardKanban;
}

export function listarCardsPrazosApi(inicio: string, fim: string) {
  const sp = new URLSearchParams({ inicio, fim });
  return requisitarApi<{ dados: KanbanCardPrazoDto[] }>(`/kanban/cards/prazos?${sp.toString()}`);
}

export function listarAgendaApi(inicio?: string, fim?: string) {
  const sp = new URLSearchParams();
  if (inicio) {
    sp.set("inicio", inicio);
  }
  if (fim) {
    sp.set("fim", fim);
  }
  const q = sp.toString();
  return requisitarApi<{ dados: AgendaEventoDto[]; total: number }>(
    `/agenda/eventos${q ? `?${q}` : ""}`,
  );
}

export function criarAgendaEventoApi(dados: {
  titulo: string;
  inicio: string;
  fim: string;
  visibilidade: VisibilidadeAgenda;
  regra_recorrencia?: RegraRecorrenciaAgenda | null;
  recorrencia_n?: number | null;
  usuario_id?: number;
  descricao?: string | null;
  imovel_id?: number | null;
  lead_id?: number | null;
}) {
  return requisitarApi<{ evento: AgendaEventoDto }>("/agenda/eventos", {
    metodo: "POST",
    corpo: dados,
  });
}

export function removerAgendaEventoApi(id: number, escopo: EscopoAgenda = "so_esta") {
  return requisitarApi<void>(`/agenda/eventos/${id}?escopo=${escopo}`, { metodo: "DELETE" });
}

export function revogarTokenIcsApi() {
  return requisitarApi<{ token: string; feed_caminho: string }>("/agenda/token/revogar", {
    metodo: "POST",
    corpo: {},
  });
}

export function listarNotasApi(
  estado?: EstadoNota,
  vinculos?: { imovel_id?: number; lead_id?: number; pessoa_id?: number },
) {
  const sp = new URLSearchParams();
  if (estado) {
    sp.set("estado", estado);
  }
  if (vinculos?.imovel_id) {
    sp.set("imovel_id", String(vinculos.imovel_id));
  }
  if (vinculos?.lead_id) {
    sp.set("lead_id", String(vinculos.lead_id));
  }
  if (vinculos?.pessoa_id) {
    sp.set("pessoa_id", String(vinculos.pessoa_id));
  }
  const q = sp.toString();
  return requisitarApi<{ dados: NotaDto[]; arvore: NotaArvoreDto[] }>(`/notas${q ? `?${q}` : ""}`);
}

export function criarNotaApi(dados: {
  parent_id?: number | null;
  titulo: string;
  conteudo: Record<string, unknown>;
  imovel_id?: number | null;
  lead_id?: number | null;
  pessoa_id?: number | null;
}) {
  return requisitarApi<NotaDto>("/notas", { metodo: "POST", corpo: dados });
}

export function atualizarNotaApi(
  id: number,
  dados: {
    versao: number;
    titulo?: string;
    conteudo?: Record<string, unknown>;
    imovel_id?: number | null;
    lead_id?: number | null;
    pessoa_id?: number | null;
  },
) {
  return requisitarApi<NotaDto>(`/notas/${id}`, { metodo: "PATCH", corpo: dados });
}

export function apagarNotaApi(id: number) {
  return requisitarApi<void>(`/notas/${id}`, { metodo: "DELETE" });
}

export function favoritarNotaApi(id: number, favorita: boolean) {
  return requisitarApi<NotaDto>(`/notas/${id}/favorito`, {
    metodo: "POST",
    corpo: { favorita },
  });
}

export function listarVersoesNotaApi(id: number) {
  return requisitarApi<{ dados: NotaVersaoDto[] }>(`/notas/${id}/versoes`);
}

export function restaurarVersaoNotaApi(id: number, versao: number) {
  return requisitarApi<NotaDto>(`/notas/${id}/versoes/${versao}/restaurar`, {
    metodo: "POST",
    corpo: {},
  });
}

export function listarTabelasLivresApi() {
  return requisitarApi<{ dados: TabelaLivreDto[] }>("/tabelas-livres");
}

export function criarTabelaLivreApi(dados: { nome: string; esquema: ColunaTabelaLivreInput[] }) {
  return requisitarApi<TabelaLivreDto>("/tabelas-livres", { metodo: "POST", corpo: dados });
}

export function buscarTabelaLivreApi(id: number) {
  return requisitarApi<TabelaLivreDto>(`/tabelas-livres/${id}`);
}

export function atualizarEsquemaTabelaLivreApi(id: number, esquema: ColunaTabelaLivreInput[]) {
  return requisitarApi<TabelaLivreDto>(`/tabelas-livres/${id}/esquema`, {
    metodo: "PUT",
    corpo: { esquema, purgar_removidas: false },
  });
}

export function listarLinhasTabelaLivreApi(id: number) {
  return requisitarApi<{ dados: TabelaLivreLinhaDto[] }>(`/tabelas-livres/${id}/linhas`);
}

export function criarLinhaTabelaLivreApi(id: number, dados: Record<string, unknown>) {
  return requisitarApi<TabelaLivreLinhaDto>(`/tabelas-livres/${id}/linhas`, {
    metodo: "POST",
    corpo: { dados },
  });
}

export function previaCsvTabelaLivreApi(id: number, conteudo_csv: string) {
  return requisitarApi<{
    total_linhas: number;
    validas: number;
    rejeicoes: Array<{ linha: number; coluna?: string; motivo: string }>;
    previa_linhas: Record<string, unknown>[];
  }>(`/tabelas-livres/${id}/importacao/previa`, {
    metodo: "POST",
    corpo: { conteudo_csv },
  });
}

export function gravarCsvTabelaLivreApi(id: number, conteudo_csv: string) {
  return requisitarApi<{
    total_linhas: number;
    gravadas: number;
    rejeicoes: Array<{ linha: number; coluna?: string; motivo: string }>;
  }>(`/tabelas-livres/${id}/importacao/gravar`, {
    metodo: "POST",
    corpo: { conteudo_csv },
  });
}

export async function exportarCsvTabelaLivreApi(id: number): Promise<void> {
  await baixarArquivoApi(`/tabelas-livres/${id}/exportacao.csv`, `tabela-${id}.csv`);
}

export function listarObservacoesCardApi(cardId: number) {
  return requisitarApi<{ dados: ObservacaoProdutividadeDto[] }>(
    `/kanban/cards/${cardId}/observacoes`,
  );
}

export function criarObservacaoCardApi(cardId: number, texto: string) {
  return requisitarApi<ObservacaoProdutividadeDto>(`/kanban/cards/${cardId}/observacoes`, {
    metodo: "POST",
    corpo: { texto },
  });
}

export function listarObservacoesEventoApi(eventoId: number) {
  return requisitarApi<{ dados: ObservacaoProdutividadeDto[] }>(
    `/agenda/eventos/${eventoId}/observacoes`,
  );
}

export function criarObservacaoEventoApi(eventoId: number, texto: string) {
  return requisitarApi<ObservacaoProdutividadeDto>(`/agenda/eventos/${eventoId}/observacoes`, {
    metodo: "POST",
    corpo: { texto },
  });
}

export function removerObservacaoApi(id: number) {
  return requisitarApi<void>(`/produtividade/observacoes/${id}`, { metodo: "DELETE" });
}
