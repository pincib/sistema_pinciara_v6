import { DominioErro } from "./erros.js";

export const CEM_POR_CENTO_PB = 10000;
export const UM_POR_CENTO_PB = 100;

export function ehPontoBaseValido(valor: number): boolean {
  return Number.isInteger(valor) && valor >= 0 && valor <= CEM_POR_CENTO_PB;
}

export function somaPontosBase(cotas: readonly number[]): number {
  let soma = 0;
  for (const cota of cotas) {
    soma += cota;
  }
  return soma;
}

export function cotasSomamCemPorCento(cotas: readonly number[]): boolean {
  if (cotas.length === 0) {
    return false;
  }
  for (const cota of cotas) {
    if (!Number.isInteger(cota) || cota <= 0) {
      return false;
    }
  }
  return somaPontosBase(cotas) === CEM_POR_CENTO_PB;
}

export function converterPercentualParaPb(texto: string): number {
  const limpo = texto.trim().replace(/%$/, "").trim();
  if (!/^-?\d+(,\d{1,2})?$/.test(limpo)) {
    throw new DominioErro("VALIDACAO", "Percentual inválido");
  }
  const negativo = limpo.startsWith("-");
  const semSinal = negativo ? limpo.slice(1) : limpo;
  const [parteInteira = "0", parteDecimal = ""] = semSinal.split(",");
  const pb =
    Number.parseInt(parteInteira, 10) * 100 + Number.parseInt(parteDecimal.padEnd(2, "0"), 10);
  return negativo ? -pb : pb;
}

export function formatarPontosBase(pontosBase: number): string {
  const negativo = pontosBase < 0;
  const abs = Math.abs(pontosBase);
  const inteiro = Math.trunc(abs / 100);
  const decimal = String(abs % 100).padStart(2, "0");
  return `${negativo ? "-" : ""}${inteiro},${decimal}%`;
}
