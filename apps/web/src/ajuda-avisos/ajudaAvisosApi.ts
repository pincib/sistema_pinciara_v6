import { requisitarApi } from "../api/cliente.js";

export interface BlocoAjudaDto {
  bloco: string;
  titulo: string;
  resumo: string;
  detalhes: string[];
  visto: boolean;
  visto_em: string | null;
}

export interface TermoGlossarioDto {
  termo: string;
  titulo: string;
  definicao: string;
}

export interface ParcelaExemploAjudaDto {
  pessoa_id: number;
  nome: string;
  tipo_pessoa: "PF" | "PJ";
  cota_pb: number;
  base_centavos: string;
  base_formatada: string;
  taxa_adm_centavos: string;
  taxa_adm_formatada: string;
  irrf_centavos: string;
  irrf_formatado: string;
  liquido_centavos: string;
  liquido_formatado: string;
}

export interface GuiaAjudaDto {
  blocos: BlocoAjudaDto[];
  glossario: TermoGlossarioDto[];
  exemplo_numerico: {
    entradas: {
      aluguel_mensal_centavos: string;
      inicio_contrato: string;
      fim_contrato: string;
      competencia: string;
      condominio_nao_repassavel_centavos: string;
      taxa_adm_pb: number;
      vencimento: string;
      data_pagamento: string;
    };
    cobranca: {
      dias_vigencia: number;
      dias_mes: number;
      aluguel_pro_rata_centavos: string;
      aluguel_pro_rata_formatado: string;
      condominio_centavos: string;
      valor_nominal_centavos: string;
      valor_nominal_formatado: string;
    };
    baixa: {
      dias_atraso: number;
      multa_centavos: string;
      multa_formatada: string;
      juros_centavos: string;
      juros_formatado: string;
      total_pago_centavos: string;
      total_pago_formatado: string;
    };
    repasse: {
      base_total_centavos: string;
      base_total_formatada: string;
      taxa_adm_total_centavos: string;
      taxa_adm_total_formatada: string;
      parcelas: ParcelaExemploAjudaDto[];
    };
  };
}

export interface AvisoItemDto {
  id: number;
  tipo: string;
  mensagem: string;
  link: string | null;
  lido_em: string | null;
  criado_em: string;
  origem_chave: string;
}

export interface ListaAvisosDto {
  dados: AvisoItemDto[];
  nao_lidos: number;
  pagina: number;
  limite: number;
  total: number;
}

export interface PreferenciasAvisosDto {
  usuario_id: number;
  sino: boolean;
  atualizado_em: string | null;
}

export function obterGuiaAjudaApi() {
  return requisitarApi<GuiaAjudaDto>("/ajuda/guia");
}

export function marcarBlocoAjudaVistoApi(bloco: string) {
  return requisitarApi<{ usuario_id: number; bloco: string; visto_em: string }>(
    `/ajuda/marcas/${bloco}`,
    { metodo: "PUT" },
  );
}

export function listarAvisosApi(params?: {
  lido?: boolean | undefined;
  pagina?: number | undefined;
  limite?: number | undefined;
}) {
  const sp = new URLSearchParams({
    pagina: String(params?.pagina ?? 1),
    limite: String(params?.limite ?? 20),
  });
  if (params?.lido !== undefined) {
    sp.set("lido", params.lido ? "true" : "false");
  }
  return requisitarApi<ListaAvisosDto>(`/avisos?${sp.toString()}`);
}

export function marcarAvisoLidoApi(id: number) {
  return requisitarApi<{ id: number; lido_em: string | null }>(`/avisos/${id}/lido`, {
    metodo: "POST",
    corpo: {},
  });
}

export function marcarTodosAvisosLidosApi() {
  return requisitarApi<{ marcados: number }>("/avisos/lidos", { metodo: "POST", corpo: {} });
}

export function obterPreferenciasAvisosApi() {
  return requisitarApi<PreferenciasAvisosDto>("/avisos/preferencias");
}

export function atualizarPreferenciasAvisosApi(sino: boolean) {
  return requisitarApi<PreferenciasAvisosDto>("/avisos/preferencias", {
    metodo: "PUT",
    corpo: { sino },
  });
}
