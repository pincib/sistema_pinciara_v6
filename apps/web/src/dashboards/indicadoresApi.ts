import type { PeriodoIndicador } from "@pinciara/shared";
import { requisitarApi } from "../api/cliente.js";

export interface TotaisFinanceiroDto {
  previsto_centavos: string;
  recebido_centavos: string;
  atrasado_centavos: string;
  despesas_centavos: string;
  repasses_pendentes_centavos: string;
  saldo_razao_centavos: string;
  cobrancas_total: number;
  cobrancas_pagas: number;
  cobrancas_no_prazo: number;
  cobrancas_atrasadas: number;
  inadimplencia_pb: number;
  adimplencia_pb: number;
  pontualidade_pb: number;
}

export interface TotaisComercialDto {
  leads_total: number;
  leads_ativos: number;
  leads_ganhos: number;
  leads_perdidos: number;
  sla_cumprido: number;
  sla_estourado: number;
  followups_pendentes: number;
  taxa_conversao_pb: number;
  sla_cumprido_pb: number;
}

export interface TotaisAdministrativoDto {
  imoveis_total: number;
  imoveis_locados: number;
  imoveis_disponiveis: number;
  imoveis_pendentes: number;
  pessoas_pendentes: number;
  taxa_ocupacao_pb: number;
  contratos_ativos: number;
  contratos_a_vencer_60d: number;
  manutencoes_abertas: number;
  manutencoes_recorrentes: number;
  vistorias_abertas: number;
  seguros_a_vencer_30d: number;
}

export interface PeriodoResumoDto {
  tipo?: PeriodoIndicador;
  inicio: string;
  fim: string;
}

export interface SerieTextoDto {
  nome: string;
  dados: string[];
}

export interface SerieNumeroDto {
  nome: string;
  dados: number[];
}

export interface IndicadorFinanceiroResposta {
  series: SerieTextoDto[];
  categorias: string[];
  total: TotaisFinanceiroDto;
  periodo: PeriodoResumoDto;
  comparacao?: { total: TotaisFinanceiroDto; periodo: PeriodoResumoDto };
}

export interface IndicadorComercialResposta {
  series: SerieNumeroDto[];
  categorias: string[];
  total: TotaisComercialDto;
  portais?: Array<{ nome: string; quantidade: number }>;
  periodo: PeriodoResumoDto;
  comparacao?: { total: TotaisComercialDto; periodo: PeriodoResumoDto };
}

export interface IndicadorAdministrativoResposta {
  series: SerieNumeroDto[];
  categorias: string[];
  total: TotaisAdministrativoDto;
  periodo: PeriodoResumoDto;
}

export type IndicadorInicioResposta =
  | {
      perfil: "gestor";
      series: SerieTextoDto[] | SerieNumeroDto[];
      categorias: string[];
      total: {
        financeiro?: TotaisFinanceiroDto;
        comercial: TotaisComercialDto;
        administrativo: TotaisAdministrativoDto;
      };
      atividade_recente: Array<{
        id: string;
        acao: string;
        entidade: string;
        entidade_id: string | null;
        criado_em: string;
      }>;
      periodo: PeriodoResumoDto;
    }
  | ({ perfil: "financeiro" } & IndicadorFinanceiroResposta)
  | ({ perfil: "administrativo" } & IndicadorAdministrativoResposta)
  | ({
      perfil: "comercial";
      meus_followups: Array<{
        id: number;
        lead_id: number;
        lead_nome: string;
        data_agendada: string;
        tipo: string;
      }>;
      agenda_hoje: Array<{
        id: number;
        titulo: string;
        inicio: string;
        fim: string;
      }>;
    } & IndicadorComercialResposta);

export interface FiltroPeriodoIndicadores {
  periodo: PeriodoIndicador;
  inicio?: string;
  fim?: string;
  comparar?: boolean;
}

function montarQuery(filtro: FiltroPeriodoIndicadores): string {
  const sp = new URLSearchParams({ periodo: filtro.periodo });
  if (filtro.periodo === "personalizado" && filtro.inicio && filtro.fim) {
    sp.set("inicio", filtro.inicio);
    sp.set("fim", filtro.fim);
  }
  if (filtro.comparar !== undefined) {
    sp.set("comparar", filtro.comparar ? "true" : "false");
  }
  return sp.toString();
}

export function obterIndicadoresInicioApi(filtro: FiltroPeriodoIndicadores) {
  return requisitarApi<IndicadorInicioResposta>(`/indicadores/inicio?${montarQuery(filtro)}`);
}

export function obterIndicadoresFinanceiroApi(filtro: FiltroPeriodoIndicadores) {
  return requisitarApi<IndicadorFinanceiroResposta>(
    `/indicadores/financeiro?${montarQuery(filtro)}`,
  );
}

export function obterIndicadoresComercialApi(filtro: FiltroPeriodoIndicadores) {
  return requisitarApi<IndicadorComercialResposta>(`/indicadores/comercial?${montarQuery(filtro)}`);
}

export function obterIndicadoresAdministrativoApi(filtro: FiltroPeriodoIndicadores) {
  return requisitarApi<IndicadorAdministrativoResposta>(
    `/indicadores/administrativo?${montarQuery(filtro)}`,
  );
}

export interface IndicadorProprietariosResposta {
  total: {
    proprietarios_total: number;
    com_imovel: number;
    sem_imovel: number;
    pendentes: number;
    sem_telefone: number;
    sem_email: number;
    sem_dados_bancarios: number;
  };
  distribuicao: Array<{ faixa: string; quantidade: number }>;
  top: Array<{ id: number; codigo: string; nome: string; imoveis: number }>;
  bimestral: {
    atualizar: number;
    contatado: number;
    atualizado: number;
    retirado: number;
    invalido: number;
  } | null;
}

export function obterIndicadoresProprietariosApi() {
  return requisitarApi<IndicadorProprietariosResposta>("/indicadores/proprietarios");
}
