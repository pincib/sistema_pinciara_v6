import { DominioErro } from "@pinciara/shared";

export const MAX_LINHAS_CSV = 5_000;

export interface CsvParseado {
  separador: ";" | ",";
  colunas: string[];
  linhas: Array<Record<string, string>>;
}

function splitLinhasCsv(texto: string, separador: string): string[][] {
  const linhas: string[][] = [];
  let atualLinha: string[] = [];
  let atualCampo = "";
  let emAspas = false;

  const empurrarLinha = () => {
    linhas.push(atualLinha);
    if (linhas.length > MAX_LINHAS_CSV + 1) {
      throw new DominioErro(
        "VALIDACAO",
        `CSV excede o limite máximo de ${MAX_LINHAS_CSV} linhas por importação`,
      );
    }
    atualLinha = [];
    atualCampo = "";
  };

  for (let i = 0; i < texto.length; i += 1) {
    const ch = texto[i] ?? "";
    const prox = texto[i + 1];

    if (emAspas) {
      if (ch === '"' && prox === '"') {
        atualCampo += '"';
        i += 1;
      } else if (ch === '"') {
        emAspas = false;
      } else {
        atualCampo += ch;
      }
      continue;
    }

    if (ch === '"') {
      emAspas = true;
    } else if (ch === separador) {
      atualLinha.push(atualCampo.trim());
      atualCampo = "";
    } else if (ch === "\r" && prox === "\n") {
      atualLinha.push(atualCampo.trim());
      empurrarLinha();
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      atualLinha.push(atualCampo.trim());
      empurrarLinha();
    } else {
      atualCampo += ch;
    }
  }

  if (atualCampo.length > 0 || atualLinha.length > 0) {
    atualLinha.push(atualCampo.trim());
    empurrarLinha();
  }

  return linhas.filter((l) => l.some((cel) => cel.length > 0));
}

export function parsearCsvImportacao(
  conteudoRaw: string,
  separadorExplicito?: ";" | ",",
): CsvParseado {
  const semBom = conteudoRaw.startsWith("\uFEFF") ? conteudoRaw.slice(1) : conteudoRaw;
  const primeiraLinha = semBom.split(/\r?\n/, 1)[0] ?? "";
  const qtdPontoVirgula = (primeiraLinha.match(/;/g) ?? []).length;
  const qtdVirgula = (primeiraLinha.match(/,/g) ?? []).length;
  const separador: ";" | "," = separadorExplicito ?? (qtdPontoVirgula >= qtdVirgula ? ";" : ",");

  const matriz = splitLinhasCsv(semBom, separador);
  if (matriz.length < 2) {
    throw new DominioErro("VALIDACAO", "CSV deve conter cabeçalho e ao menos uma linha de dados");
  }

  const colunasBrutas = matriz[0] ?? [];
  const colunas = colunasBrutas.map((c) => c.trim());
  if (colunas.some((c) => c.length === 0) || new Set(colunas).size !== colunas.length) {
    throw new DominioErro("VALIDACAO", "Cabeçalho do CSV contém colunas vazias ou duplicadas");
  }

  const linhas: Array<Record<string, string>> = [];
  for (let i = 1; i < matriz.length; i += 1) {
    const celulas = matriz[i] ?? [];
    const obj: Record<string, string> = {};
    for (let c = 0; c < colunas.length; c += 1) {
      const col = colunas[c] ?? "";
      obj[col] = celulas[c] ?? "";
    }
    linhas.push(obj);
  }

  return { separador, colunas, linhas };
}
