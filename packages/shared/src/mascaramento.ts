const CHAVES_DOCUMENTO = new Set(["cpf", "cnpj", "cpf_cnpj", "cpfcnpj", "documento"]);
const CHAVES_SEGREDOS = new Set([
  "senha",
  "senhahash",
  "senha_hash",
  "senhaatual",
  "senhanova",
  "token",
  "tokenhash",
  "token_hash",
  "csrf",
  "segredo",
  "chavesecreta",
  "chave_secreta",
  "secret",
  "password",
]);

export function somenteDigitos(valor: string): string {
  return valor.replace(/\D+/g, "");
}

/**
 * Mascara CPF e CNPJ ocultando os 6 primeiros dígitos do CPF (ou 8 do CNPJ) e os verificadores.
 */
export function mascararCpfCnpj(valor: string): string {
  const digitos = somenteDigitos(valor);
  if (digitos.length === 11) {
    return `***.***.${digitos.slice(6, 9)}-**`;
  }
  if (digitos.length === 14) {
    return `**.***.***/${digitos.slice(8, 12)}-**`;
  }
  return "***";
}

/**
 * Oculta eventuais padrões de CPF (11 dígitos) ou CNPJ (14 dígitos) em textos livres.
 */
export function mascararCpfsCnpjsEmTexto(texto: string): string {
  return texto
    .replace(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, (match) => mascararCpfCnpj(match))
    .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, (match) => mascararCpfCnpj(match))
    .replace(/(?<!\d)(\d{14}|\d{11})(?!\d)/g, (match) => mascararCpfCnpj(match));
}

function normalizarChave(chave: string): string {
  return chave.toLowerCase().replace(/[^a-z0-9_]/g, "");
}

function ehChaveSegredo(chave: string): boolean {
  const norm = normalizarChave(chave);
  if (CHAVES_SEGREDOS.has(norm)) {
    return true;
  }
  return norm.includes("senha") || norm.includes("secret") || norm.includes("token");
}

function ehChaveDocumento(chave: string): boolean {
  return CHAVES_DOCUMENTO.has(normalizarChave(chave));
}

export function sanitizarParaAuditoria(valor: unknown): unknown {
  if (valor === null || valor === undefined) {
    return valor;
  }
  if (Array.isArray(valor)) {
    return valor.map((item) => sanitizarParaAuditoria(item));
  }
  if (typeof valor !== "object") {
    return valor;
  }

  const entrada = valor as Record<string, unknown>;
  const saida: Record<string, unknown> = {};
  for (const [chave, item] of Object.entries(entrada)) {
    if (ehChaveSegredo(chave)) {
      saida[chave] = "[OMITIDO]";
    } else if (ehChaveDocumento(chave) && typeof item === "string") {
      saida[chave] = mascararCpfCnpj(item);
    } else {
      saida[chave] = sanitizarParaAuditoria(item);
    }
  }
  return saida;
}
