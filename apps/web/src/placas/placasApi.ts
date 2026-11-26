import type {
  AtualizarPlacaInput,
  ChaveMinimoPlacaInput,
  CriarPlacaInput,
  EstadoPlaca,
  ItemMinimoPlacaInput,
  MaterialPlaca,
  MoverPlacaInput,
  PretensaoPlaca,
} from "@pinciara/shared";
import { requisitarApi } from "../api/cliente.js";

export interface PlacaDto {
  id: number;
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
  versao: number;
  criado_em?: string;
  atualizado_em?: string;
  deletado_em?: string | null;
}

export interface PlacaMinimoQuadroDto {
  material: MaterialPlaca;
  altura_cm: number;
  comprimento_cm: number;
  pretensao: PretensaoPlaca;
  quantidade_minima: number;
  quantidade_estoque?: number;
  quantidade_a_fazer?: number;
  quantidade_disponivel?: number;
  falta?: number;
  atualizado_em: string;
}

export interface QuadroPlacasDto {
  colunas: {
    minimo: PlacaMinimoQuadroDto[];
    estoque: PlacaDto[];
    a_fazer: PlacaDto[];
    utilizadas: PlacaDto[];
    manutencao: PlacaDto[];
  };
  faltas: PlacaMinimoQuadroDto[];
  contadores: {
    minimo: number;
    faltas: number;
    estoque: number;
    a_fazer: number;
    utilizadas: number;
    manutencao: number;
  };
}

export interface PlacaMovimentoDto {
  id: string;
  placa_id: number;
  usuario_id: number | null;
  de_estado: string | null;
  para_estado: EstadoPlaca;
  de_imovel_id: number | null;
  para_imovel_id: number | null;
  observacao: string | null;
  criado_em: string;
}

export async function obterQuadroPlacasApi(): Promise<QuadroPlacasDto> {
  return requisitarApi("/negocios/placas/quadro");
}

export async function listarPlacasApi(filtros: {
  q?: string | undefined;
  estado?: EstadoPlaca | undefined;
  material?: MaterialPlaca | undefined;
}): Promise<{ dados: PlacaDto[]; total: number }> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(filtros)) {
    if (v !== undefined && v !== "") {
      qs.set(k, String(v));
    }
  }
  const suf = qs.toString() ? `?${qs.toString()}` : "";
  return requisitarApi(`/placas${suf}`);
}

export async function criarPlacaApi(corpo: CriarPlacaInput): Promise<PlacaDto> {
  return requisitarApi("/placas", { metodo: "POST", corpo });
}

export async function atualizarPlacaApi(id: number, corpo: AtualizarPlacaInput): Promise<PlacaDto> {
  return requisitarApi(`/placas/${id}`, { metodo: "PATCH", corpo });
}

export async function moverPlacaApi(id: number, corpo: MoverPlacaInput): Promise<PlacaDto> {
  return requisitarApi(`/placas/${id}/mover`, { metodo: "POST", corpo });
}

export async function listarMovimentosPlacaApi(id: number): Promise<PlacaMovimentoDto[]> {
  const r = await requisitarApi<{ dados: PlacaMovimentoDto[] }>(`/placas/${id}/movimentos`);
  return r.dados ?? [];
}

export async function apagarPlacaApi(id: number): Promise<void> {
  await requisitarApi(`/placas/${id}`, { metodo: "DELETE" });
}

export async function listarMinimosPlacasApi(): Promise<PlacaMinimoQuadroDto[]> {
  const r = await requisitarApi<{ dados: PlacaMinimoQuadroDto[] }>("/placas/minimos");
  return r.dados ?? [];
}

export async function salvarMinimosPlacasApi(
  itens: ItemMinimoPlacaInput[],
): Promise<PlacaMinimoQuadroDto[]> {
  const r = await requisitarApi<{ dados: PlacaMinimoQuadroDto[] }>("/placas/minimos", {
    metodo: "PUT",
    corpo: { itens },
  });
  return r.dados ?? [];
}

export async function apagarMinimoPlacaApi(chave: ChaveMinimoPlacaInput): Promise<void> {
  await requisitarApi("/placas/minimos", { metodo: "DELETE", corpo: chave });
}

export async function criarFaltantesPlacasApi(): Promise<{ criadas: PlacaDto[]; total: number }> {
  return requisitarApi("/placas/minimos/criar-faltantes", { metodo: "POST" });
}
