import { arredondarMeioCentavoParaCima, diferencaDias } from "@pinciara/shared";

export interface ParametrosCalculoEncargos {
  valorNominalCentavos: bigint;
  vencimentoEfetivoIso: string;
  dataPagamentoIso: string;
}

export interface ResultadoEncargos {
  diasAtraso: number;
  multaCentavos: bigint;
  jurosCentavos: bigint;
  totalDevidoCentavos: bigint;
}

/**
 * Função única do sistema para cálculo de encargos por atraso:
 * - No dia do vencimento ou antes: zero de multa e juros.
 * - Após vencimento efetivo: multa única de 2% + juros de 1% a.m. pro rata die (base 30 dias),
 *   sempre com arredondamento meio centavo para cima.
 */
export function calcularEncargos(params: ParametrosCalculoEncargos): ResultadoEncargos {
  const diasAtraso = diferencaDias(params.vencimentoEfetivoIso, params.dataPagamentoIso);
  if (diasAtraso <= 0 || params.valorNominalCentavos <= 0n) {
    return {
      diasAtraso: 0,
      multaCentavos: 0n,
      jurosCentavos: 0n,
      totalDevidoCentavos: params.valorNominalCentavos,
    };
  }

  const multaCentavos = arredondarMeioCentavoParaCima(params.valorNominalCentavos * 200n, 10_000n);
  const jurosCentavos = arredondarMeioCentavoParaCima(
    params.valorNominalCentavos * 100n * BigInt(diasAtraso),
    10_000n * 30n,
  );

  return {
    diasAtraso,
    multaCentavos,
    jurosCentavos,
    totalDevidoCentavos: params.valorNominalCentavos + multaCentavos + jurosCentavos,
  };
}
