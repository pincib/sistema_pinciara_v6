export interface FaixaIrrfSemente {
  vigencia_inicio: string;
  faixa: number;
  limite_inferior_centavos: string;
  limite_superior_centavos: string | null;
  aliquota_pb: number;
  deducao_centavos: string;
}

/**
 * Semente demo de IRRF desativada (áreas Financeiro e Administrativo desligadas).
 */
export const FAIXAS_IRRF_2024_02: readonly FaixaIrrfSemente[] = [];
