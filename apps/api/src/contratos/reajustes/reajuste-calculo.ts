import {
  arredondarMeioCentavoParaCima,
  calcularAniversarioReajuste,
  DominioErro,
} from "@pinciara/shared";

export interface ResultadoCalculoReajuste {
  variacaoAplicadaPb: number;
  aluguelReajustadoCentavos: bigint;
  deflacaoBloqueada: boolean;
}

export function calcularValorReajustado(
  aluguelAnteriorCentavos: bigint,
  variacaoIndicePb: number,
  opcoes: { permitirDeflacao?: boolean } = {},
): ResultadoCalculoReajuste {
  if (aluguelAnteriorCentavos <= 0n) {
    throw new DominioErro("REGRA_NEGOCIO", "Aluguel anterior deve ser positivo para reajuste");
  }

  const permitirDeflacao = opcoes.permitirDeflacao ?? false;
  const ehDeflacao = variacaoIndicePb < 0;
  const deflacaoBloqueada = ehDeflacao && !permitirDeflacao;
  const variacaoAplicadaPb = deflacaoBloqueada ? 0 : variacaoIndicePb;

  if (variacaoAplicadaPb === 0) {
    return {
      variacaoAplicadaPb: 0,
      aluguelReajustadoCentavos: aluguelAnteriorCentavos,
      deflacaoBloqueada,
    };
  }

  const delta = arredondarMeioCentavoParaCima(
    aluguelAnteriorCentavos * BigInt(variacaoAplicadaPb),
    10000n,
  );
  const aluguelReajustadoCentavos = aluguelAnteriorCentavos + delta;
  if (aluguelReajustadoCentavos <= 0n) {
    throw new DominioErro(
      "REGRA_NEGOCIO",
      "Aluguel reajustado não pode resultar em zero ou negativo",
    );
  }

  return {
    variacaoAplicadaPb,
    aluguelReajustadoCentavos,
    deflacaoBloqueada,
  };
}

export function calcularProximoAniversarioContrato(dataBaseIso: string, hojeIso: string): string {
  const anoBase = Number.parseInt(dataBaseIso.slice(0, 4), 10);
  const anoHoje = Number.parseInt(hojeIso.slice(0, 4), 10);
  let anoAlvo = Math.max(anoHoje, anoBase + 1);
  let aniversario = calcularAniversarioReajuste(dataBaseIso, anoAlvo);
  if (aniversario < hojeIso) {
    anoAlvo += 1;
    aniversario = calcularAniversarioReajuste(dataBaseIso, anoAlvo);
  }
  return aniversario;
}
