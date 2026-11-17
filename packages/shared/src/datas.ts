import { DominioErro } from "./erros.js";

const REGEX_COMPETENCIA = /^(\d{4})-(0[1-9]|1[0-2])$/;
const REGEX_DATA_ISO = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MS_POR_DIA = 86_400_000;

export function ehCompetenciaValida(competencia: string): boolean {
  return REGEX_COMPETENCIA.test(competencia);
}

export function ehDataIsoValida(dataIso: string): boolean {
  const match = REGEX_DATA_ISO.exec(dataIso);
  if (!match) {
    return false;
  }
  const ano = Number.parseInt(match[1] ?? "0", 10);
  const mes = Number.parseInt(match[2] ?? "0", 10);
  const dia = Number.parseInt(match[3] ?? "0", 10);
  return dia <= ultimoDiaDoMes(ano, mes);
}

function parseCompetencia(competencia: string): { ano: number; mes: number } {
  const match = REGEX_COMPETENCIA.exec(competencia);
  if (!match) {
    throw new DominioErro("VALIDACAO", `Competência inválida: ${competencia}`);
  }
  return {
    ano: Number.parseInt(match[1] ?? "0", 10),
    mes: Number.parseInt(match[2] ?? "0", 10),
  };
}

function parseDataIso(dataIso: string): { ano: number; mes: number; dia: number } {
  const match = REGEX_DATA_ISO.exec(dataIso);
  if (!match) {
    throw new DominioErro("VALIDACAO", `Data inválida: ${dataIso}`);
  }
  const ano = Number.parseInt(match[1] ?? "0", 10);
  const mes = Number.parseInt(match[2] ?? "0", 10);
  const dia = Number.parseInt(match[3] ?? "0", 10);
  if (dia > ultimoDiaDoMes(ano, mes)) {
    throw new DominioErro("VALIDACAO", `Data inexistente no calendário: ${dataIso}`);
  }
  return { ano, mes, dia };
}

function formatarDataIso(ano: number, mes: number, dia: number): string {
  return `${String(ano).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

export function ehAnoBissexto(ano: number): boolean {
  return (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
}

export function ultimoDiaDoMes(ano: number, mes: number): number {
  if (mes === 2) {
    return ehAnoBissexto(ano) ? 29 : 28;
  }
  if (mes === 4 || mes === 6 || mes === 9 || mes === 11) {
    return 30;
  }
  if (mes >= 1 && mes <= 12) {
    return 31;
  }
  throw new DominioErro("VALIDACAO", `Mês inválido: ${mes}`);
}

export function somarMesesCompetencia(competencia: string, deltaMeses: number): string {
  const { ano, mes } = parseCompetencia(competencia);
  const totalMeses = ano * 12 + (mes - 1) + deltaMeses;
  const novoAno = Math.floor(totalMeses / 12);
  const novoMes = (((totalMeses % 12) + 12) % 12) + 1;
  return `${String(novoAno).padStart(4, "0")}-${String(novoMes).padStart(2, "0")}`;
}

export function extrairCompetencia(dataIso: string): string {
  const { ano, mes } = parseDataIso(dataIso);
  return `${String(ano).padStart(4, "0")}-${String(mes).padStart(2, "0")}`;
}

export function compararCompetencia(a: string, b: string): number {
  parseCompetencia(a);
  parseCompetencia(b);
  return a < b ? -1 : a > b ? 1 : 0;
}

export function somarDias(dataIso: string, dias: number): string {
  const { ano, mes, dia } = parseDataIso(dataIso);
  const dt = new Date(Date.UTC(ano, mes - 1, dia + dias));
  return formatarDataIso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function diferencaDias(inicioIso: string, fimIso: string): number {
  const a = parseDataIso(inicioIso);
  const b = parseDataIso(fimIso);
  const utcA = Date.UTC(a.ano, a.mes - 1, a.dia);
  const utcB = Date.UTC(b.ano, b.mes - 1, b.dia);
  return Math.trunc((utcB - utcA) / MS_POR_DIA);
}

/**
 * Dia 29, 30 ou 31 vira o último dia do mês e nunca antecipa para o mês anterior.
 */
export function calcularDataVencimentoBase(competencia: string, diaVencimento: number): string {
  if (!Number.isInteger(diaVencimento) || diaVencimento < 1 || diaVencimento > 31) {
    throw new DominioErro("VALIDACAO", "Dia de vencimento deve estar entre 1 e 31");
  }
  const { ano, mes } = parseCompetencia(competencia);
  const ultimo = ultimoDiaDoMes(ano, mes);
  const dia = Math.min(diaVencimento, ultimo);
  return formatarDataIso(ano, mes, dia);
}

export function ehDiaUtil(
  dataIso: string,
  feriados: ReadonlySet<string> | readonly string[],
): boolean {
  const { ano, mes, dia } = parseDataIso(dataIso);
  const diaSemana = new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay();
  if (diaSemana === 0 || diaSemana === 6) {
    return false;
  }
  const conjunto = feriados instanceof Set ? feriados : new Set(feriados);
  return !conjunto.has(dataIso);
}

export function proximoDiaUtil(
  dataIso: string,
  feriados: ReadonlySet<string> | readonly string[],
): string {
  const conjunto = feriados instanceof Set ? feriados : new Set(feriados);
  let atual = dataIso;
  while (!ehDiaUtil(atual, conjunto)) {
    atual = somarDias(atual, 1);
  }
  return atual;
}

export function calcularVencimentoEfetivo(
  competencia: string,
  diaVencimento: number,
  feriados: ReadonlySet<string> | readonly string[],
): string {
  return proximoDiaUtil(calcularDataVencimentoBase(competencia, diaVencimento), feriados);
}

export function somarDiasUteis(
  dataIso: string,
  quantidadeDiasUteis: number,
  feriados: ReadonlySet<string> | readonly string[],
): string {
  if (!Number.isInteger(quantidadeDiasUteis) || quantidadeDiasUteis < 0) {
    throw new DominioErro("VALIDACAO", "Quantidade de dias úteis deve ser não negativa");
  }
  const conjunto = feriados instanceof Set ? feriados : new Set(feriados);
  let atual = dataIso;
  let restantes = quantidadeDiasUteis;
  while (restantes > 0) {
    atual = somarDias(atual, 1);
    if (ehDiaUtil(atual, conjunto)) {
      restantes -= 1;
    }
  }
  return atual;
}

/**
 * Calcula aniversário anual de reajuste preservando 29/02 -> 28/02 em anos não bissextos.
 */
export function calcularAniversarioReajuste(dataBaseIso: string, anoAlvo: number): string {
  const { mes, dia } = parseDataIso(dataBaseIso);
  const ultimo = ultimoDiaDoMes(anoAlvo, mes);
  return formatarDataIso(anoAlvo, mes, Math.min(dia, ultimo));
}

export function dataHojeSaoPaulo(agora: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(agora);

  const ano = partes.find((p) => p.type === "year")?.value ?? "1970";
  const mes = partes.find((p) => p.type === "month")?.value ?? "01";
  const dia = partes.find((p) => p.type === "day")?.value ?? "01";
  return `${ano}-${mes}-${dia}`;
}
