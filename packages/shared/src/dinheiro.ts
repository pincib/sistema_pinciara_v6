import { DominioErro } from "./erros.js";
import { cotasSomamCemPorCento } from "./percentual.js";

export function somar(...valores: readonly bigint[]): bigint {
  let total = 0n;
  for (const valor of valores) {
    total += valor;
  }
  return total;
}

export function subtrair(minuendo: bigint, subtraendo: bigint): bigint {
  return minuendo - subtraendo;
}

/**
 * Divide numerador por denominador arredondando meio centavo para longe do zero.
 */
export function arredondarMeioCentavoParaCima(numerador: bigint, denominador: bigint): bigint {
  if (denominador <= 0n) {
    throw new DominioErro("VALIDACAO", "Denominador deve ser positivo");
  }
  if (numerador === 0n) {
    return 0n;
  }
  const negativo = numerador < 0n;
  const abs = negativo ? -numerador : numerador;
  let quociente = abs / denominador;
  const resto = abs % denominador;
  if (resto * 2n >= denominador) {
    quociente += 1n;
  }
  return negativo ? -quociente : quociente;
}

export function multiplicarPb(valorCentavos: bigint, pontosBase: number): bigint {
  if (!Number.isInteger(pontosBase)) {
    throw new DominioErro("VALIDACAO", "Pontos-base devem ser inteiros");
  }
  return arredondarMeioCentavoParaCima(valorCentavos * BigInt(pontosBase), 10000n);
}

/**
 * Rateia centavos por cotas em pontos-base usando maior resto para garantir soma exata.
 */
export function dividirPorCotas(totalCentavos: bigint, cotasPb: readonly number[]): bigint[] {
  if (!cotasSomamCemPorCento(cotasPb)) {
    throw new DominioErro("REGRA_NEGOCIO", "Cotas devem ser positivas e somar 10000 pontos-base");
  }
  const negativo = totalCentavos < 0n;
  const absTotal = negativo ? -totalCentavos : totalCentavos;

  const itens = cotasPb.map((cota, indice) => {
    const produto = absTotal * BigInt(cota);
    return {
      indice,
      base: produto / 10000n,
      resto: produto % 10000n,
    };
  });

  let somaBases = 0n;
  for (const item of itens) {
    somaBases += item.base;
  }

  let faltam = absTotal - somaBases;
  const ordenados = [...itens].sort((a, b) => {
    if (b.resto !== a.resto) {
      return b.resto > a.resto ? 1 : -1;
    }
    return a.indice - b.indice;
  });

  for (const item of ordenados) {
    if (faltam <= 0n) {
      break;
    }
    item.base += 1n;
    faltam -= 1n;
  }

  return itens.map((item) => (negativo ? -item.base : item.base));
}

/**
 * Divide valor em parcelas iguais distribuindo centavos residuais nas primeiras parcelas.
 */
export function parcelar(totalCentavos: bigint, quantidadeParcelas: number): bigint[] {
  if (!Number.isInteger(quantidadeParcelas) || quantidadeParcelas <= 0) {
    throw new DominioErro("VALIDACAO", "Quantidade de parcelas deve ser inteiro positivo");
  }
  const negativo = totalCentavos < 0n;
  const absTotal = negativo ? -totalCentavos : totalCentavos;
  const qtd = BigInt(quantidadeParcelas);
  const base = absTotal / qtd;
  const resto = absTotal % qtd;

  const resultado: bigint[] = [];
  for (let i = 0n; i < qtd; i += 1n) {
    const valor = i < resto ? base + 1n : base;
    resultado.push(negativo ? -valor : valor);
  }
  return resultado;
}

/**
 * Converte texto monetário pt-BR (ex.: "1.500,50", "R$ 1.500,50", "-25,09") em centavos bigint.
 */
export function converterReaisParaCentavos(texto: string): bigint {
  const semPrefixo = texto
    .trim()
    .replace(/^R\$\s*/i, "")
    .replace(/\s+/g, "");
  if (semPrefixo.length === 0) {
    throw new DominioErro("VALIDACAO", "Valor monetário obrigatório");
  }

  const negativo = semPrefixo.startsWith("-");
  const semSinal = negativo ? semPrefixo.slice(1) : semPrefixo;
  if (semSinal.length === 0) {
    throw new DominioErro("VALIDACAO", "Valor monetário inválido");
  }

  let inteiroBruto: string;
  let decimalBruto: string;

  if (semSinal.includes(",")) {
    const matchComVirgula = /^(\d{1,3}(?:\.\d{3})*|\d+),(\d{1,2})$/.exec(semSinal);
    if (!matchComVirgula) {
      throw new DominioErro("VALIDACAO", "Formato monetário inválido");
    }
    inteiroBruto = matchComVirgula[1] ?? "0";
    decimalBruto = (matchComVirgula[2] ?? "0").padEnd(2, "0");
  } else {
    const matchSemVirgula = /^(\d{1,3}(?:\.\d{3})*|\d+)$/.exec(semSinal);
    if (!matchSemVirgula) {
      throw new DominioErro("VALIDACAO", "Formato monetário inválido");
    }
    inteiroBruto = matchSemVirgula[1] ?? "0";
    decimalBruto = "00";
  }

  const inteiroLimpo = inteiroBruto.replaceAll(".", "");
  const centavos = BigInt(inteiroLimpo) * 100n + BigInt(decimalBruto);
  return negativo ? -centavos : centavos;
}

export function formatarReais(centavos: bigint): string {
  const negativo = centavos < 0n;
  const abs = negativo ? -centavos : centavos;
  const inteiro = (abs / 100n).toString();
  const decimal = (abs % 100n).toString().padStart(2, "0");
  const inteiroFormatado = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negativo ? "-" : ""}R$ ${inteiroFormatado},${decimal}`;
}
