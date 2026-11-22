import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export interface ViolacaoFloat {
  arquivo: string;
  linha: number;
  regra: string;
  trecho: string;
}

const DIRETORIOS_ALVO = [
  "apps/api/src",
  "packages/shared/src",
  "apps/web/src",
  "apps/api/db/migrations",
] as const;

const EXTENSOES_ALVO = new Set([".ts", ".tsx", ".sql"]);
const REGEX_EXCECAO = /(?:\/\/|--)\s*dinheiro-ok:\s*\S+/;

const REGRAS_LINHA: ReadonlyArray<{ nome: string; regex: RegExp }> = [
  { nome: "Number.parseFloat proibido", regex: /\bNumber\.parseFloat\b/ },
  { nome: "parseFloat proibido", regex: /(?<!Number\.)\bparseFloat\b/ },
  { nome: "Number() aplicado a valor proibido", regex: /(?<!\.)\bNumber\s*\(/ },
  { nome: "toFixed() proibido sem dinheiro-ok", regex: /\.toFixed\s*\(/ },
  { nome: "Math.round() proibido sem dinheiro-ok", regex: /\bMath\.round\s*\(/ },
  {
    nome: "Math.floor/ceil/trunc em contexto monetário proibido",
    regex:
      /\bMath\.(?:floor|ceil|trunc)\s*\([^)]*(?:centavos|valor|aluguel|multa|juros|repasse|irrf|despesa|saldo)/i,
  },
  {
    nome: "coerção unária + em contexto monetário proibida",
    regex:
      /(?:[=(,:[]|\breturn)\s*\+[a-zA-Z0-9_.]*(?:centavos|valor|aluguel|multa|juros|repasse|irrf|despesa|saldo)/i,
  },
  {
    nome: "coluna _centavos com tipo float/real/double/numeric/decimal",
    regex:
      /\b[a-z0-9_]*_centavos\b[^,\n;)]*\b(?:float\d*|real|double(?:\s+precision)?|numeric|decimal)\b/i,
  },
];

function listarArquivos(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  const resultado: string[] = [];
  for (const entrada of readdirSync(dir)) {
    const completo = join(dir, entrada);
    const info = statSync(completo);
    if (info.isDirectory()) {
      resultado.push(...listarArquivos(completo));
    } else if (EXTENSOES_ALVO.has(extname(completo))) {
      resultado.push(completo);
    }
  }
  return resultado;
}

export function analisarConteudoSemFloat(
  caminhoRelativo: string,
  conteudo: string,
): ViolacaoFloat[] {
  const violacoes: ViolacaoFloat[] = [];
  const linhas = conteudo.split(/\r?\n/);

  for (let idx = 0; idx < linhas.length; idx += 1) {
    const linha = linhas[idx] ?? "";
    if (REGEX_EXCECAO.test(linha)) {
      continue;
    }
    for (const regra of REGRAS_LINHA) {
      if (regra.regex.test(linha)) {
        violacoes.push({
          arquivo: caminhoRelativo,
          linha: idx + 1,
          regra: regra.nome,
          trecho: linha.trim(),
        });
      }
    }
  }

  return violacoes;
}

export function verificarRepositorioSemFloat(raiz: string = process.cwd()): ViolacaoFloat[] {
  const violacoes: ViolacaoFloat[] = [];
  for (const dirRel of DIRETORIOS_ALVO) {
    const dirAbs = resolve(raiz, dirRel);
    for (const arquivo of listarArquivos(dirAbs)) {
      const rel = relative(raiz, arquivo);
      const conteudo = readFileSync(arquivo, "utf8");
      violacoes.push(...analisarConteudoSemFloat(rel, conteudo));
    }
  }
  return violacoes;
}

const ehExecucaoDireta =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (ehExecucaoDireta) {
  const violacoes = verificarRepositorioSemFloat(process.cwd());
  if (violacoes.length > 0) {
    console.error("Violações de ponto flutuante em contexto monetário encontradas:");
    for (const v of violacoes) {
      console.error(`- ${v.arquivo}:${v.linha} [${v.regra}] ${v.trecho}`);
    }
    process.exit(1);
  }
  console.log("check-no-float: nenhuma violação encontrada.");
}
