import {
  arredondarMeioCentavoParaCima,
  dataHojeSaoPaulo,
  diferencaDias,
  type IndicadoresQueryInput,
  type PeriodoIndicador,
  somarDias,
  somarMesesCompetencia,
  ultimoDiaDoMes,
} from "@pinciara/shared";

export interface JanelaPeriodo {
  inicio: string;
  fim: string;
  competencias: string[];
}

export interface PeriodoResolvido {
  tipo: PeriodoIndicador;
  referencia: string;
  inicio: string;
  fim: string;
  competencias: string[];
  anterior: JanelaPeriodo;
}

function listarCompetenciasNoIntervalo(inicioIso: string, fimIso: string): string[] {
  const compInicio = inicioIso.slice(0, 7);
  const compFim = fimIso.slice(0, 7);
  const lista: string[] = [];
  let atual = compInicio;
  while (atual <= compFim && lista.length < 48) {
    lista.push(atual);
    atual = somarMesesCompetencia(atual, 1);
  }
  return lista;
}

export function resolverPeriodoIndicador(
  query: IndicadoresQueryInput,
  agora: Date = new Date(),
): PeriodoResolvido {
  const hoje = dataHojeSaoPaulo(agora);
  const compAtual = hoje.slice(0, 7);

  let inicio: string;
  let fim: string;

  switch (query.periodo) {
    case "7d": {
      inicio = somarDias(hoje, -6);
      fim = hoje;
      break;
    }
    case "30d": {
      inicio = somarDias(hoje, -29);
      fim = hoje;
      break;
    }
    case "mes": {
      const [anoStr = "2026", mesStr = "01"] = compAtual.split("-");
      const ultimo = ultimoDiaDoMes(Number.parseInt(anoStr, 10), Number.parseInt(mesStr, 10));
      inicio = `${compAtual}-01`;
      fim = `${compAtual}-${String(ultimo).padStart(2, "0")}`;
      break;
    }
    case "12m": {
      const compIni = somarMesesCompetencia(compAtual, -11);
      const [anoStr = "2026", mesStr = "01"] = compAtual.split("-");
      const ultimo = ultimoDiaDoMes(Number.parseInt(anoStr, 10), Number.parseInt(mesStr, 10));
      inicio = `${compIni}-01`;
      fim = `${compAtual}-${String(ultimo).padStart(2, "0")}`;
      break;
    }
    case "personalizado": {
      inicio = query.inicio ?? hoje;
      fim = query.fim ?? hoje;
      break;
    }
  }

  let antInicio: string;
  let antFim: string;
  if (query.periodo === "mes") {
    const compAnt = somarMesesCompetencia(compAtual, -1);
    const [anoStr = "2026", mesStr = "01"] = compAnt.split("-");
    const ultimo = ultimoDiaDoMes(Number.parseInt(anoStr, 10), Number.parseInt(mesStr, 10));
    antInicio = `${compAnt}-01`;
    antFim = `${compAnt}-${String(ultimo).padStart(2, "0")}`;
  } else if (query.periodo === "12m") {
    const compAntFim = somarMesesCompetencia(compAtual, -12);
    const compAntIni = somarMesesCompetencia(compAtual, -23);
    const [anoStr = "2026", mesStr = "01"] = compAntFim.split("-");
    const ultimo = ultimoDiaDoMes(Number.parseInt(anoStr, 10), Number.parseInt(mesStr, 10));
    antInicio = `${compAntIni}-01`;
    antFim = `${compAntFim}-${String(ultimo).padStart(2, "0")}`;
  } else {
    const dias = diferencaDias(inicio, fim) + 1;
    antFim = somarDias(inicio, -1);
    antInicio = somarDias(inicio, -dias);
  }

  return {
    tipo: query.periodo,
    referencia: hoje,
    inicio,
    fim,
    competencias: listarCompetenciasNoIntervalo(inicio, fim),
    anterior: {
      inicio: antInicio,
      fim: antFim,
      competencias: listarCompetenciasNoIntervalo(antInicio, antFim),
    },
  };
}

export function calcularPontosBase(parte: bigint, total: bigint): number {
  if (total <= 0n || parte <= 0n) {
    return 0;
  }
  const pb = arredondarMeioCentavoParaCima(parte * 10000n, total);
  return Number.parseInt(pb.toString(), 10);
}
