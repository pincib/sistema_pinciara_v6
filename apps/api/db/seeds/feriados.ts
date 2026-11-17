import type { TipoFeriado } from "@pinciara/shared";

function somarDiasSeed(dataIso: string, dias: number): string {
  const [ano = 2026, mes = 1, dia = 1] = dataIso.split("-").map((p) => Number.parseInt(p, 10));
  const ms = Date.UTC(ano, mes - 1, dia + dias);
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(
    dt.getUTCDate(),
  ).padStart(2, "0")}`;
}

export interface FeriadoSeed {
  data: string;
  descricao: string;
  tipo: TipoFeriado;
}

/**
 * Algoritmo de Meeus para cálculo exato da Páscoa gregoriana.
 */
function calcularPascoaIso(ano: number): string {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

export function gerarFeriadosPublicosPorAno(ano: number): FeriadoSeed[] {
  const pascoa = calcularPascoaIso(ano);
  return [
    { data: `${ano}-01-01`, descricao: "Confraternização Universal", tipo: "nacional" },
    { data: somarDiasSeed(pascoa, -48), descricao: "Carnaval (Segunda-feira)", tipo: "estadual" },
    { data: somarDiasSeed(pascoa, -47), descricao: "Carnaval (Terça-feira)", tipo: "estadual" },
    { data: somarDiasSeed(pascoa, -2), descricao: "Sexta-Feira Santa", tipo: "nacional" },
    { data: `${ano}-04-21`, descricao: "Tiradentes", tipo: "nacional" },
    { data: `${ano}-04-23`, descricao: "Dia de São Jorge (RJ)", tipo: "estadual" },
    { data: `${ano}-05-01`, descricao: "Dia Mundial do Trabalho", tipo: "nacional" },
    { data: somarDiasSeed(pascoa, 60), descricao: "Corpus Christi", tipo: "municipal" },
    { data: `${ano}-06-24`, descricao: "Dia de São João Batista (Niterói)", tipo: "municipal" },
    { data: `${ano}-09-07`, descricao: "Independência do Brasil", tipo: "nacional" },
    { data: `${ano}-10-12`, descricao: "Nossa Senhora Aparecida", tipo: "nacional" },
    { data: `${ano}-11-02`, descricao: "Finados", tipo: "nacional" },
    { data: `${ano}-11-15`, descricao: "Proclamação da República", tipo: "nacional" },
    {
      data: `${ano}-11-20`,
      descricao: "Dia Nacional de Zumbi e da Consciência Negra",
      tipo: "nacional",
    },
    { data: `${ano}-11-22`, descricao: "Aniversário de Niterói", tipo: "municipal" },
    { data: `${ano}-12-25`, descricao: "Natal", tipo: "nacional" },
  ];
}

export function gerarCargaInicialFeriados(): FeriadoSeed[] {
  const mapa = new Map<string, FeriadoSeed>();
  for (const ano of [2024, 2025, 2026, 2027, 2028]) {
    for (const item of gerarFeriadosPublicosPorAno(ano)) {
      if (!mapa.has(item.data)) {
        mapa.set(item.data, item);
      }
    }
  }
  return Array.from(mapa.values()).sort((a, b) => a.data.localeCompare(b.data));
}
