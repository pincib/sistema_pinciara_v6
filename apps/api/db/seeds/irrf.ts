export interface FaixaIrrfSemente {
  vigencia_inicio: string;
  faixa: number;
  limite_inferior_centavos: string;
  limite_superior_centavos: string | null;
  aliquota_pb: number;
  deducao_centavos: string;
}

/**
 * Tabela progressiva de IRRF da vigência 2024-02-01 (migrada da v5).
 * P2: marcada como "a validar com o contador" antes de uso fiscal definitivo.
 */
export const FAIXAS_IRRF_2024_02: readonly FaixaIrrfSemente[] = [
  {
    vigencia_inicio: "2024-02-01",
    faixa: 1,
    limite_inferior_centavos: "0",
    limite_superior_centavos: "225920",
    aliquota_pb: 0,
    deducao_centavos: "0",
  },
  {
    vigencia_inicio: "2024-02-01",
    faixa: 2,
    limite_inferior_centavos: "225921",
    limite_superior_centavos: "282665",
    aliquota_pb: 750,
    deducao_centavos: "16944",
  },
  {
    vigencia_inicio: "2024-02-01",
    faixa: 3,
    limite_inferior_centavos: "282666",
    limite_superior_centavos: "375105",
    aliquota_pb: 1500,
    deducao_centavos: "38144",
  },
  {
    vigencia_inicio: "2024-02-01",
    faixa: 4,
    limite_inferior_centavos: "375106",
    limite_superior_centavos: "466468",
    aliquota_pb: 2250,
    deducao_centavos: "66277",
  },
  {
    vigencia_inicio: "2024-02-01",
    faixa: 5,
    limite_inferior_centavos: "466469",
    limite_superior_centavos: null,
    aliquota_pb: 2750,
    deducao_centavos: "89600",
  },
];
