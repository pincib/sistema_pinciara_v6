import type { CodigoErroDominio } from "@pinciara/shared";

let tokenCsrfEmMemoria: string | null = null;

export function definirTokenCsrf(token: string | null): void {
  tokenCsrfEmMemoria = token;
}

export function obterTokenCsrf(): string | null {
  return tokenCsrfEmMemoria;
}

export interface EnvelopeErroApi {
  erro?: {
    codigo?: CodigoErroDominio;
    mensagem?: string;
    campos?: Record<string, string>;
    correlacao?: string;
  };
}

export class ErroApiCliente extends Error {
  readonly status: number;
  readonly codigo: CodigoErroDominio | "DESCONHECIDO";
  readonly campos: Record<string, string> | undefined;
  readonly correlacao: string | undefined;

  constructor(
    status: number,
    codigo: CodigoErroDominio | "DESCONHECIDO",
    mensagem: string,
    campos?: Record<string, string>,
    correlacao?: string,
  ) {
    super(mensagem);
    this.name = "ErroApiCliente";
    this.status = status;
    this.codigo = codigo;
    this.campos = campos;
    this.correlacao = correlacao;
  }
}

export type MetodoHttp = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface OpcoesRequisicaoApi {
  metodo?: MetodoHttp;
  corpo?: unknown;
  cabecalhos?: Record<string, string>;
  signal?: AbortSignal;
}

const METODOS_MUTACAO = new Set<MetodoHttp>(["POST", "PUT", "PATCH", "DELETE"]);

export async function requisitarApi<TResposta>(
  caminho: string,
  opcoes: OpcoesRequisicaoApi = {},
): Promise<TResposta> {
  const metodo = opcoes.metodo ?? "GET";
  const cabecalhos = new Headers(opcoes.cabecalhos);

  if (opcoes.corpo !== undefined && !cabecalhos.has("Content-Type")) {
    cabecalhos.set("Content-Type", "application/json");
  }
  if (METODOS_MUTACAO.has(metodo) && tokenCsrfEmMemoria && !cabecalhos.has("X-CSRF-Token")) {
    cabecalhos.set("X-CSRF-Token", tokenCsrfEmMemoria);
  }

  const resposta = await fetch(`/api/v1${caminho}`, {
    method: metodo,
    credentials: "include",
    headers: cabecalhos,
    ...(opcoes.corpo !== undefined ? { body: JSON.stringify(opcoes.corpo) } : {}),
    ...(opcoes.signal !== undefined ? { signal: opcoes.signal } : {}),
  });

  if (resposta.status === 204) {
    return undefined as TResposta;
  }

  const texto = await resposta.text();
  const dados = texto.length > 0 ? (JSON.parse(texto) as unknown) : null;

  if (!resposta.ok) {
    const envelope = (dados ?? {}) as EnvelopeErroApi;
    throw new ErroApiCliente(
      resposta.status,
      envelope.erro?.codigo ?? "DESCONHECIDO",
      envelope.erro?.mensagem ?? `Erro HTTP ${resposta.status}`,
      envelope.erro?.campos,
      envelope.erro?.correlacao,
    );
  }

  return dados as TResposta;
}

export interface RespostaSessao {
  usuario: { id: number; nome: string; email: string; perfil: string };
  modulos: string[];
  csrf: string;
}

export async function obterSessao(): Promise<RespostaSessao> {
  const sessao = await requisitarApi<RespostaSessao>("/auth/sessao");
  definirTokenCsrf(sessao.csrf);
  return sessao;
}
