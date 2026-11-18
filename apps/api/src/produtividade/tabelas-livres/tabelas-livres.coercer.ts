import {
  type ColunaTabelaLivreInput,
  converterReaisParaCentavos,
  DominioErro,
  ehDataIsoValida,
} from "@pinciara/shared";

const BOOLS_VERDADEIROS = new Set(["true", "1", "sim", "s", "yes", "y"]);
const BOOLS_FALSOS = new Set(["false", "0", "nao", "não", "n", "no"]);

export function coercerValorColunaTabelaLivre(
  coluna: ColunaTabelaLivreInput,
  bruto: unknown,
  origem: "json" | "csv",
): unknown {
  if (bruto === undefined || bruto === null) {
    return null;
  }

  if (typeof bruto === "string" && bruto.trim() === "") {
    return null;
  }

  switch (coluna.tipo) {
    case "texto":
      return String(bruto).trim();

    case "inteiro": {
      if (typeof bruto === "number") {
        if (!Number.isSafeInteger(bruto)) {
          throw new DominioErro("VALIDACAO", `Coluna "${coluna.nome}" exige número inteiro`);
        }
        return bruto;
      }
      const txt = String(bruto).trim();
      if (!/^-?\d+$/.test(txt)) {
        throw new DominioErro("VALIDACAO", `Coluna "${coluna.nome}" exige número inteiro`);
      }
      const inteiro = Number.parseInt(txt, 10);
      if (!Number.isSafeInteger(inteiro)) {
        throw new DominioErro(
          "VALIDACAO",
          `Valor inteiro fora do limite na coluna "${coluna.nome}"`,
        );
      }
      return inteiro;
    }

    case "dinheiro": {
      if (typeof bruto === "bigint") {
        return bruto.toString();
      }
      if (typeof bruto === "number") {
        if (!Number.isSafeInteger(bruto)) {
          throw new DominioErro(
            "VALIDACAO",
            `Coluna "${coluna.nome}" exige centavos inteiros ou texto monetário pt-BR`,
          );
        }
        return String(bruto);
      }
      const txt = String(bruto).trim();
      if (origem === "json" && /^-?\d+$/.test(txt)) {
        return BigInt(txt).toString();
      }
      return converterReaisParaCentavos(txt).toString();
    }

    case "booleano": {
      if (typeof bruto === "boolean") {
        return bruto;
      }
      const norm = String(bruto).trim().toLowerCase();
      if (BOOLS_VERDADEIROS.has(norm)) {
        return true;
      }
      if (BOOLS_FALSOS.has(norm)) {
        return false;
      }
      throw new DominioErro("VALIDACAO", `Coluna "${coluna.nome}" exige valor booleano`);
    }

    case "data": {
      const txt = String(bruto).trim();
      if (!ehDataIsoValida(txt)) {
        throw new DominioErro("VALIDACAO", `Coluna "${coluna.nome}" exige data YYYY-MM-DD`);
      }
      return txt;
    }

    case "selecao": {
      const txt = String(bruto).trim();
      if (!coluna.opcoes.includes(txt)) {
        throw new DominioErro(
          "VALIDACAO",
          `Valor "${txt}" inválido para seleção em "${coluna.nome}"`,
        );
      }
      return txt;
    }
  }
}

export function validarDadosLinhaTabelaLivre(
  colunasAtivas: readonly ColunaTabelaLivreInput[],
  entrada: Record<string, unknown>,
  origem: "json" | "csv",
): Record<string, unknown> {
  const mapaPorId = new Map<string, ColunaTabelaLivreInput>();
  for (const col of colunasAtivas) {
    mapaPorId.set(col.id, col);
  }

  const resultado: Record<string, unknown> = {};
  for (const col of colunasAtivas) {
    if (col.id in entrada) {
      resultado[col.id] = coercerValorColunaTabelaLivre(col, entrada[col.id], origem);
    }
  }

  for (const chave of Object.keys(entrada)) {
    if (!mapaPorId.has(chave)) {
      throw new DominioErro("VALIDACAO", `Coluna desconhecida ou inativa: "${chave}"`);
    }
  }

  return resultado;
}
