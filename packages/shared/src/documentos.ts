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
 * Lista oficial de DDDs válidos no plano de numeração da ANATEL.
 */
const DDDS_BR_VALIDOS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38, 41, 42, 43,
  44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 77,
  79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

/**
 * Normaliza telefone brasileiro para o padrão DDI 55 + DDD (ANATEL) + 8 (fixo) ou 9 (celular) dígitos.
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
  if (!DDDS_BR_VALIDOS.has(ddd)) {
    throw new DominioErro("VALIDACAO", "DDD inválido", {
      campos: { telefone: "DDD inválido" },
    });
  }
  const numeroLocal = digitos.slice(4);
  if (todosDigitosIguais(numeroLocal)) {
    throw new DominioErro("VALIDACAO", "Telefone inválido (sequência repetida)", {
      campos: { telefone: "Telefone inválido" },
    });
  }
  if (numeroLocal.length === 9) {
    if (!/^9[1-9]\d{7}$/.test(numeroLocal)) {
      if (ddd === 55 && DDDS_BR_VALIDOS.has(Number.parseInt(numeroLocal.slice(0, 2), 10))) {
        throw new DominioErro(
          "VALIDACAO",
          "Telefone incompleto: DDI 55 informado no lugar do DDD (verifique os dígitos finais)",
          {
            campos: { telefone: "DDI 55 informado no lugar do DDD" },
          },
        );
      }
      throw new DominioErro("VALIDACAO", "Celular inválido (9 dígitos deve iniciar com 9)", {
        campos: { telefone: "Celular inválido (deve iniciar com 9)" },
      });
    }
  } else if (!/^[2-5]\d{7}$/.test(numeroLocal)) {
    const msg =
      numeroLocal[0] === "9"
        ? "Celular incompleto (adicione o 9º dígito)"
        : "Telefone fixo inválido (8 dígitos deve iniciar com 2 a 5)";
    throw new DominioErro("VALIDACAO", msg, {
      campos: { telefone: msg },
    });
  }
  return digitos;
}

/**
 * Formata telefone brasileiro normalizado (55 + DDD + 8/9 dígitos) para exibição legível.
 */
export function formatarTelefoneBr(valor: string | null | undefined): string {
  if (!valor) {
    return "";
  }
  const digitos = somenteDigitos(valor);
  const local =
    digitos.startsWith("55") && (digitos.length === 12 || digitos.length === 13)
      ? digitos.slice(2)
      : digitos;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return valor;
}
