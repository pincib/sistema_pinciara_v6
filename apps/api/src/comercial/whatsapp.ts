import { DominioErro, normalizarTelefoneBr, somenteDigitos } from "@pinciara/shared";

export interface OpcoesLinkWaMe {
  telefone: string;
  mensagem: string;
  ddd?: string | undefined;
  ddi?: string | undefined;
}

export interface ResultadoLinkWaMe {
  telefone_wa: string;
  mensagem: string;
  url: string;
}

export function formatarTelefoneWaMe(telefone: string, ddd?: string, ddi = "55"): string {
  let digitos = somenteDigitos(telefone);
  if (!digitos) {
    throw new DominioErro("VALIDACAO", "Telefone inválido para WhatsApp");
  }

  if (ddi === "55" && digitos.startsWith("55") && digitos.length >= 12) {
    digitos = digitos.slice(2);
  }

  if (ddd) {
    if (!/^[1-9]\d$/.test(ddd)) {
      throw new DominioErro("VALIDACAO", "DDD inválido", { campos: { ddd: "DDD inválido" } });
    }
    const numeroSemDdd = digitos.length >= 10 ? digitos.slice(2) : digitos;
    digitos = `${ddd}${numeroSemDdd}`;
  }

  if (ddi === "55") {
    return normalizarTelefoneBr(`55${digitos}`);
  }

  const completo = `${somenteDigitos(ddi)}${digitos}`;
  if (!/^\d{8,15}$/.test(completo)) {
    throw new DominioErro("VALIDACAO", "Número internacional inválido para WhatsApp");
  }
  return completo;
}

export function renderizarModeloMensagem(
  template: string,
  variaveis: Record<string, string>,
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, chave: string) =>
    Object.hasOwn(variaveis, chave) ? (variaveis[chave] ?? "") : "",
  );
}

export function montarLinkWaMe(opcoes: OpcoesLinkWaMe): ResultadoLinkWaMe {
  const telefoneWa = formatarTelefoneWaMe(opcoes.telefone, opcoes.ddd, opcoes.ddi);
  const url = `https://wa.me/${telefoneWa}?text=${encodeURIComponent(opcoes.mensagem)}`;
  return {
    telefone_wa: telefoneWa,
    mensagem: opcoes.mensagem,
    url,
  };
}
