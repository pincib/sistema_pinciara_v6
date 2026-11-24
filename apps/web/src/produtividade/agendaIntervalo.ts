export type VisaoAgenda = "dia" | "semana" | "mes";

export interface IntervaloAgenda {
  inicioData: string;
  fimData: string;
  inicioIso: string;
  fimIso: string;
}

export function adicionarDiasIso(iso: string, delta: number): string {
  const dt = new Date(`${iso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

export function inicioSemanaIso(iso: string): string {
  const dt = new Date(`${iso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() - dt.getUTCDay());
  return dt.toISOString().slice(0, 10);
}

export function diasDoMes(ano: number, mesZero: number): Array<string | null> {
  const primeiro = new Date(Date.UTC(ano, mesZero, 1, 12));
  const ultimo = new Date(Date.UTC(ano, mesZero + 1, 0, 12));
  const celulas: Array<string | null> = Array.from({ length: primeiro.getUTCDay() }, () => null);
  for (let d = 1; d <= ultimo.getUTCDate(); d += 1) {
    celulas.push(
      `${String(ano)}-${String(mesZero + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    );
  }
  return celulas;
}

export function calcularIntervaloAgenda(visao: VisaoAgenda, dataBase: string): IntervaloAgenda {
  let inicioData: string;
  let fimData: string;

  if (visao === "dia") {
    inicioData = dataBase;
    fimData = dataBase;
  } else if (visao === "semana") {
    inicioData = inicioSemanaIso(dataBase);
    fimData = adicionarDiasIso(inicioData, 6);
  } else {
    const [a, m] = dataBase.split("-").map((x) => Number.parseInt(x, 10));
    const ano = a || 2026;
    const mesZero = (m || 1) - 1;
    const ultimo = new Date(Date.UTC(ano, mesZero + 1, 0, 12));
    inicioData = `${String(ano)}-${String(mesZero + 1).padStart(2, "0")}-01`;
    fimData = ultimo.toISOString().slice(0, 10);
  }

  return {
    inicioData,
    fimData,
    inicioIso: `${inicioData}T00:00:00-03:00`,
    fimIso: `${fimData}T23:59:59-03:00`,
  };
}
