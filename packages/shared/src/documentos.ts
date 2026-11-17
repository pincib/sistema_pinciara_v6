import { DominioErro } from "./erros.js";
import { somenteDigitos } from "./mascaramento.js";

function todosDigitosIguais(digitos: string): boolean {
  const primeiro = digitos[0];
  return primeiro !== undefined && [...digitos].every((ch) => ch === primeiro);
}

export function validarCpf(valor: string): string {
  const digitos = somenteDigitos(valor);
  if (digitos.length !== 11 || todosDigitosIguais(digitos)) {
    throw new DominioErro("VALIDACAO", "CPF inválido", { campos: { cpf_cnpj: "CPF inválido" } });
  }

  let soma = 0;
  for (let i = 0; i < 9; i += 1) {
    soma += Number.parseInt(digitos[i] ?? "0", 10) * (10 - i);
  }
  let dv1 = (soma * 10) % 11;
  if (dv1 === 10) dv1 = 0;
  if (dv1 !== Number.parseInt(digitos[9] ?? "0", 10)) {
    throw new DominioErro("VALIDACAO", "CPF inválido", { campos: { cpf_cnpj: "CPF inválido" } });
  }

  soma = 0;
  for (let i = 0; i < 10; i += 1) {
    soma += Number.parseInt(digitos[i] ?? "0", 10) * (11 - i);
  }
  let dv2 = (soma * 10) % 11;
  if (dv2 === 10) dv2 = 0;
  if (dv2 !== Number.parseInt(digitos[10] ?? "0", 10)) {
    throw new DominioErro("VALIDACAO", "CPF inválido", { campos: { cpf_cnpj: "CPF inválido" } });
  }

  return digitos;
}

export function validarCnpj(valor: string): string {
  const digitos = somenteDigitos(valor);
  if (digitos.length !== 14 || todosDigitosIguais(digitos)) {
    throw new DominioErro("VALIDACAO", "CNPJ inválido", { campos: { cpf_cnpj: "CNPJ inválido" } });
  }

  const pesos1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let soma = 0;
  for (let i = 0; i < 12; i += 1) {
    soma += Number.parseInt(digitos[i] ?? "0", 10) * (pesos1[i] ?? 0);
  }
  const resto1 = soma % 11;
  const dv1 = resto1 < 2 ? 0 : 11 - resto1;
  if (dv1 !== Number.parseInt(digitos[12] ?? "0", 10)) {
    throw new DominioErro("VALIDACAO", "CNPJ inválido", { campos: { cpf_cnpj: "CNPJ inválido" } });
  }

  const pesos2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  soma = 0;
  for (let i = 0; i < 13; i += 1) {
    soma += Number.parseInt(digitos[i] ?? "0", 10) * (pesos2[i] ?? 0);
  }
  const resto2 = soma % 11;
  const dv2 = resto2 < 2 ? 0 : 11 - resto2;
  if (dv2 !== Number.parseInt(digitos[13] ?? "0", 10)) {
    throw new DominioErro("VALIDACAO", "CNPJ inválido", { campos: { cpf_cnpj: "CNPJ inválido" } });
  }

  return digitos;
}

export function validarCpfCnpjPorTipo(tipo: "PF" | "PJ", valor: string): string {
  return tipo === "PF" ? validarCpf(valor) : validarCnpj(valor);
}

/**
 * Normaliza telefone brasileiro para o padrão DDI 55 + DDD (11..99) + 8 ou 9 dígitos.
 */
export function normalizarTelefoneBr(valor: string): string {
  let digitos = somenteDigitos(valor);
  if (digitos.length === 10 || digitos.length === 11) {
    digitos = `55${digitos}`;
  }
  if (!/^55[1-9]\d{9,10}$/.test(digitos)) {
    throw new DominioErro("VALIDACAO", "Telefone inválido (use DDD e DDI 55)", {
      campos: { telefone: "Telefone inválido (use DDD + número)" },
    });
  }
  const ddd = Number.parseInt(digitos.slice(2, 4), 10);
  if (ddd < 11 || ddd > 99) {
    throw new DominioErro("VALIDACAO", "DDD inválido", {
      campos: { telefone: "DDD inválido" },
    });
  }
  return digitos;
}
