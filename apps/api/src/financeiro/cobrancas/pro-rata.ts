import { arredondarMeioCentavoParaCima, diferencaDias, ultimoDiaDoMes } from "@pinciara/shared";

export interface ResultadoProRataCompetencia {
  diasVigencia: number;
  diasMes: number;
  proRata: boolean;
  valorCentavos: bigint;
}

/**
 * Calcula valor proporcional do aluguel na competência com início e fim do contrato INCLUSIVOS.
 */
export function calcularAluguelProRataCompetencia(params: {
  aluguelCentavos: bigint;
  inicioContratoIso: string;
  fimContratoIso: string;
  competencia: string;
}): ResultadoProRataCompetencia | null {
  const [anoStr = "2026", mesStr = "01"] = params.competencia.split("-");
  const ano = Number.parseInt(anoStr, 10);
  const mes = Number.parseInt(mesStr, 10);
  const diasMes = ultimoDiaDoMes(ano, mes);

  const mesInicio = `${params.competencia}-01`;
  const mesFim = `${params.competencia}-${String(diasMes).padStart(2, "0")}`;

  if (params.fimContratoIso < mesInicio || params.inicioContratoIso > mesFim) {
    return null;
  }

  const overlapInicio = params.inicioContratoIso > mesInicio ? params.inicioContratoIso : mesInicio;
  const overlapFim = params.fimContratoIso < mesFim ? params.fimContratoIso : mesFim;
  const diasVigencia = diferencaDias(overlapInicio, overlapFim) + 1;
  if (diasVigencia <= 0) {
    return null;
  }

  const proRata = diasVigencia < diasMes;
  const valorCentavos = proRata
    ? arredondarMeioCentavoParaCima(params.aluguelCentavos * BigInt(diasVigencia), BigInt(diasMes))
    : params.aluguelCentavos;

  return {
    diasVigencia,
    diasMes,
    proRata,
    valorCentavos,
  };
}
