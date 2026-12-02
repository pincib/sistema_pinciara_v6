import type { ColunaAtualizacaoBimestral, CorEtiquetaNegocio } from "@pinciara/shared";
import { requisitarApi } from "../api/cliente.js";
import type { ModeloMensagemDto } from "../comercial/comercialApi.js";

export type { ModeloMensagemDto };

export interface CicloBimestralDto {
  id: number;
  inicio: string;
  duracao_dias: number;
  fim_previsto: string;
  estado: "aberto" | "encerrado";
  dias_restantes: number;
  vencido: boolean;
  encerrado_em: string | null;
  criado_em: string;
  cartoes_criados?: number;
}

export interface ImovelInativoResumoDto {
  id: number;
  codigo: string;
  logradouro: string;
  numero: string;
}

export interface CartaoBimestralDto {
  id: number;
  ciclo_id: number;
  proprietario_pessoa_id: number;
  proprietario_codigo: string;
  proprietario_nome: string;
  proprietario_telefone: string | null;
  etiqueta?: EtiquetaProprietarioDto | null;
  coluna: ColunaAtualizacaoBimestral;
  ultimo_contato_em: string | null;
  ultimo_atualizado_em: string | null;
  versao: number;
  total_imoveis_ativos: number;
  imoveis_ativos?: ImovelInativoResumoDto[];
  imoveis_inativos: ImovelInativoResumoDto[];
}

export interface QuadroAtualizacaoDto {
  ciclo: CicloBimestralDto | null;
  colunas: Record<ColunaAtualizacaoBimestral, CartaoBimestralDto[]>;
  contadores: Record<ColunaAtualizacaoBimestral, number>;
  progresso: { concluidos: number; total: number; percentual_pb: number };
}

export interface LinkWhatsappProprietarioDto {
  proprietario_pessoa_id: number;
  ddi_aplicado: string;
  ddd_aplicado: string | null;
  telefone_wa: string;
  mensagem: string;
  url: string;
}

export interface RegistroWhatsappProprietarioDto {
  contato: {
    id: number;
    cartao_id: number;
    canal: string;
    usuario_id: number | null;
    criado_em: string;
  };
  sugestao_mover: {
    cartao_id: number;
    coluna_sugerida: "contatado";
    versao_atual: number;
  } | null;
}

export function obterQuadroAtualizacaoApi() {
  return requisitarApi<QuadroAtualizacaoDto>("/negocios/atualizacao/quadro");
}

export function abrirCicloBimestralApi(duracao_dias?: number) {
  return requisitarApi<CicloBimestralDto>("/negocios/atualizacao/ciclos", {
    metodo: "POST",
    corpo: duracao_dias !== undefined ? { duracao_dias } : {},
  });
}

export function atualizarDuracaoCicloApi(duracao_dias: number) {
  return requisitarApi<CicloBimestralDto>("/negocios/atualizacao/ciclo", {
    metodo: "PATCH",
    corpo: { duracao_dias },
  });
}

export interface EtiquetaProprietarioDto {
  cor: CorEtiquetaNegocio;
  texto: string;
}

/** cor null remove a etiqueta. */
export function definirEtiquetaProprietarioApi(
  proprietarioPessoaId: number,
  dados: { cor: CorEtiquetaNegocio | null; texto?: string },
) {
  return requisitarApi<{
    proprietario_pessoa_id: number;
    etiqueta: EtiquetaProprietarioDto | null;
  }>(`/negocios/atualizacao/proprietarios/${proprietarioPessoaId}/etiqueta`, {
    metodo: "PUT",
    corpo: dados,
  });
}

export function moverCartaoBimestralApi(
  cartaoId: number,
  dados: { coluna: ColunaAtualizacaoBimestral; versao: number; confirmado?: boolean },
) {
  return requisitarApi<CartaoBimestralDto & { imoveis_inativados?: number }>(
    `/negocios/atualizacao/cartoes/${cartaoId}/mover`,
    { metodo: "POST", corpo: dados },
  );
}

export function reativarImovelProprietarioApi(proprietarioId: number, imovel_id: number) {
  return requisitarApi<{ id: number; codigo: string; ativo: boolean }>(
    `/negocios/atualizacao/proprietarios/${proprietarioId}/reativar-imoveis`,
    { metodo: "POST", corpo: { imovel_id } },
  );
}

export function gerarWhatsappProprietarioApi(
  proprietarioId: number,
  params?: { ddd?: string; ddi?: string; texto?: string },
) {
  const sp = new URLSearchParams();
  if (params?.ddd) {
    sp.set("ddd", params.ddd);
  }
  if (params?.ddi) {
    sp.set("ddi", params.ddi);
  }
  if (params?.texto) {
    sp.set("texto", params.texto);
  }
  const q = sp.toString();
  return requisitarApi<LinkWhatsappProprietarioDto>(
    `/negocios/atualizacao/proprietarios/${proprietarioId}/whatsapp${q ? `?${q}` : ""}`,
  );
}

export function registrarWhatsappProprietarioApi(proprietarioId: number) {
  return requisitarApi<RegistroWhatsappProprietarioDto>(
    `/negocios/atualizacao/proprietarios/${proprietarioId}/whatsapp/registro`,
    { metodo: "POST", corpo: {} },
  );
}

export function obterModeloAtualizacaoApi() {
  return requisitarApi<ModeloMensagemDto>("/negocios/modelos/atualizacao-bimestral");
}

export function atualizarModeloAtualizacaoApi(dados: {
  texto?: string;
  restaurar_original?: boolean;
}) {
  return requisitarApi<ModeloMensagemDto>("/negocios/modelos/atualizacao-bimestral", {
    metodo: "PUT",
    corpo: dados,
  });
}
