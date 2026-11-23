import { validarCnpj, validarCpf } from "@pinciara/shared";

export const EMAILS_SEED = [
  "gestor.seed@exemplo.test",
  "financeiro.seed@exemplo.test",
  "administrativo.seed@exemplo.test",
  "comercial.seed@exemplo.test",
] as const;

export const SENHA_SEED_PADRAO = "admin123";

/**
 * Garante que o seed nunca rode com NODE_ENV === 'production'.
 */
export function verificarAmbienteNaoProducao(
  nodeEnv: string | undefined = process.env.NODE_ENV,
): void {
  if (nodeEnv?.trim().toLowerCase() === "production") {
    throw new Error("BLOQUEADO: pnpm seed não pode ser executado com NODE_ENV=production.");
  }
}

/**
 * Gera um CPF sintético de 11 dígitos válido pelos dígitos verificadores.
 */
export function gerarCpfSintetico(indice: number): string {
  const baseNum = 100_000_000 + ((Math.abs(Math.trunc(indice)) * 7919) % 899_999_999);
  const base = String(baseNum).padStart(9, "0");

  // Evita sequência com todos os dígitos iguais
  const d = /^(\d)\1{8}$/.test(base) ? "123456789" : base;

  let soma1 = 0;
  for (let i = 0; i < 9; i += 1) {
    soma1 += Number.parseInt(d[i] ?? "0", 10) * (10 - i);
  }
  let dv1 = (soma1 * 10) % 11;
  if (dv1 === 10) dv1 = 0;

  let soma2 = 0;
  for (let i = 0; i < 9; i += 1) {
    soma2 += Number.parseInt(d[i] ?? "0", 10) * (11 - i);
  }
  soma2 += dv1 * 2;
  let dv2 = (soma2 * 10) % 11;
  if (dv2 === 10) dv2 = 0;

  const cpf = `${d}${dv1}${dv2}`;
  return validarCpf(cpf);
}

/**
 * Gera um CNPJ sintético de 14 dígitos válido pelos dígitos verificadores.
 */
export function gerarCnpjSintetico(indice: number): string {
  const raizNum = 10_000_000 + ((Math.abs(Math.trunc(indice)) * 65537) % 89_999_999);
  const base = `${String(raizNum).padStart(8, "0")}0001`;

  const pesos1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let soma1 = 0;
  for (let i = 0; i < 12; i += 1) {
    soma1 += Number.parseInt(base[i] ?? "0", 10) * (pesos1[i] ?? 0);
  }
  const resto1 = soma1 % 11;
  const dv1 = resto1 < 2 ? 0 : 11 - resto1;

  const comDv1 = `${base}${dv1}`;
  const pesos2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let soma2 = 0;
  for (let i = 0; i < 13; i += 1) {
    soma2 += Number.parseInt(comDv1[i] ?? "0", 10) * (pesos2[i] ?? 0);
  }
  const resto2 = soma2 % 11;
  const dv2 = resto2 < 2 ? 0 : 11 - resto2;

  const cnpj = `${comDv1}${dv2}`;
  return validarCnpj(cnpj);
}

/**
 * Gera telefone brasileiro sintético no padrão 55 + DDD + 9 + 8 dígitos.
 */
export function gerarTelefoneSintetico(indice: number): string {
  const sufixo = String(1000_0000 + (Math.abs(Math.trunc(indice)) % 89_999_999)).padStart(8, "0");
  return `55119${sufixo}`;
}

/**
 * Retorna lista ordenada (mais antiga -> mais recente) de competências AAAA-MM.
 */
export function competenciasAnteriores(
  quantidade: number,
  referencia: Date = new Date(),
): string[] {
  const resultado: string[] = [];
  const anoRef = referencia.getUTCFullYear();
  const mesRef = referencia.getUTCMonth(); // 0..11
  for (let offset = quantidade - 1; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(anoRef, mesRef - offset, 1));
    const ano = d.getUTCFullYear();
    const mes = String(d.getUTCMonth() + 1).padStart(2, "0");
    resultado.push(`${ano}-${mes}`);
  }
  return resultado;
}

/**
 * Calcula multa (2%) e juros pro-rata (1% a.m. base 30 dias) em centavos inteiros.
 */
export function calcularMultaJurosSintetico(
  nominalCentavos: bigint,
  diasAtraso: number,
): { multaCentavos: bigint; jurosCentavos: bigint } {
  if (diasAtraso <= 0 || nominalCentavos <= 0n) {
    return { multaCentavos: 0n, jurosCentavos: 0n };
  }
  const multaCentavos = (nominalCentavos * 200n) / 10_000n;
  const jurosCentavos = (nominalCentavos * 100n * BigInt(diasAtraso)) / (10_000n * 30n);
  return { multaCentavos, jurosCentavos };
}
