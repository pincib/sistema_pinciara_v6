import { arredondarMeioCentavoParaCima, diferencaDias } from "@pinciara/shared";

export interface CalculoRescisaoResultado {
  data_rescisao: string;
  fim_inclusivo: true;
  dias_do_contrato: number;
  dias_cumpridos: number;
  dias_que_faltam: number;
  multa_integral_centavos: string;
  multa_proporcional_centavos: string;
}

/**
 * Lei 8.245/91, art. 4º: multa integral × dias que faltam ÷ dias do contrato (fim inclusivo).
 */
export function calcularRescisaoLei8245(params: {
  inicioIso: string;
  fimIso: string;
  dataRescisaoIso: string;
  aluguelCentavos: bigint;
  multaMeses: number;
  multaFixaCentavos: bigint | null;
}): CalculoRescisaoResultado {
  const multaIntegral =
    params.multaFixaCentavos !== null
      ? params.multaFixaCentavos
      : params.aluguelCentavos * BigInt(params.multaMeses);

  const diasDoContrato = Math.max(1, diferencaDias(params.inicioIso, params.fimIso) + 1);

  let diasQueFaltam: number;
  if (params.dataRescisaoIso < params.inicioIso) {
    diasQueFaltam = diasDoContrato;
  } else if (params.dataRescisaoIso >= params.fimIso) {
    diasQueFaltam = 0;
  } else {
    diasQueFaltam = diferencaDias(params.dataRescisaoIso, params.fimIso);
  }

  const diasCumpridos = diasDoContrato - diasQueFaltam;

  const multaProporcional =
    diasQueFaltam === 0 || multaIntegral === 0n
      ? 0n
      : arredondarMeioCentavoParaCima(
          multaIntegral * BigInt(diasQueFaltam),
          BigInt(diasDoContrato),
        );

  return {
    data_rescisao: params.dataRescisaoIso,
    fim_inclusivo: true,
    dias_do_contrato: diasDoContrato,
    dias_cumpridos: diasCumpridos,
    dias_que_faltam: diasQueFaltam,
    multa_integral_centavos: multaIntegral.toString(),
    multa_proporcional_centavos: multaProporcional.toString(),
  };
}
