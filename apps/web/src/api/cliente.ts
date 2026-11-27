import type {
  AcaoPermissaoSistema,
  CodigoErroDominio,
  ItemBuscaGlobalDto,
  PerfilUsuario,
} from "@pinciara/shared";
import { MODULOS_FIN_ADM, perfilTemAcessoTotal } from "@pinciara/shared";

let tokenCsrfEmMemoria: string | null = null;
let handlerNaoAutenticado: (() => void) | null = null;

export function definirTokenCsrf(token: string | null): void {
  tokenCsrfEmMemoria = token;
}

export function obterTokenCsrf(): string | null {
  return tokenCsrfEmMemoria;
}

export function registrarHandlerNaoAutenticado(handler: (() => void) | null): void {
  handlerNaoAutenticado = handler;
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
  let dados: unknown = null;
  let jsonInvalido = false;
  if (texto.length > 0) {
    try {
      dados = JSON.parse(texto) as unknown;
    } catch {
      jsonInvalido = true;
    }
  }

  if (!resposta.ok) {
    if (
      resposta.status === 401 &&
      !caminho.startsWith("/auth/login") &&
      !caminho.startsWith("/auth/sessao")
    ) {
      definirTokenCsrf(null);
      handlerNaoAutenticado?.();
    }
    const envelope = (dados ?? {}) as EnvelopeErroApi;
    throw new ErroApiCliente(
      resposta.status,
      envelope.erro?.codigo ?? "DESCONHECIDO",
      envelope.erro?.mensagem ?? `Erro HTTP ${resposta.status}`,
      envelope.erro?.campos,
      envelope.erro?.correlacao,
    );
  }

  if (jsonInvalido) {
    throw new ErroApiCliente(resposta.status, "DESCONHECIDO", "Resposta inválida do servidor");
  }

  return dados as TResposta;
}

export async function baixarArquivoApi(
  caminho: string,
  nomeArquivo: string,
  opcoes: OpcoesRequisicaoApi = {},
): Promise<void> {
  const cabecalhos = new Headers(opcoes.cabecalhos);
  if (opcoes.corpo !== undefined && !cabecalhos.has("Content-Type")) {
    cabecalhos.set("Content-Type", "application/json");
  }
  if (tokenCsrfEmMemoria && !cabecalhos.has("X-CSRF-Token")) {
    cabecalhos.set("X-CSRF-Token", tokenCsrfEmMemoria);
  }
  const resposta = await fetch(`/api/v1${caminho}`, {
    method: opcoes.metodo ?? "GET",
    credentials: "include",
    headers: cabecalhos,
    ...(opcoes.corpo !== undefined ? { body: JSON.stringify(opcoes.corpo) } : {}),
    ...(opcoes.signal !== undefined ? { signal: opcoes.signal } : {}),
  });

  if (!resposta.ok) {
    if (resposta.status === 401) {
      definirTokenCsrf(null);
      handlerNaoAutenticado?.();
    }
    const texto = await resposta.text();
    let envelope: EnvelopeErroApi = {};
    if (texto.length > 0) {
      try {
        envelope = JSON.parse(texto) as EnvelopeErroApi;
      } catch {
        envelope = {};
      }
    }
    throw new ErroApiCliente(
      resposta.status,
      envelope.erro?.codigo ?? "DESCONHECIDO",
      envelope.erro?.mensagem ?? `Erro HTTP ${resposta.status}`,
      envelope.erro?.campos,
      envelope.erro?.correlacao,
    );
  }

  const blob = await resposta.blob();
  const objUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objUrl;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objUrl), 1000);
}

export interface RespostaSessao {
  usuario: {
    id: number;
    nome: string;
    email: string;
    perfil: PerfilUsuario | string;
    trocar_senha?: boolean;
  };
  modulos: string[];
  permissoes?: Record<string, AcaoPermissaoSistema[]>;
  csrf: string;
}

export function moduloAtivoSessao(sessao: RespostaSessao, modulo: string): boolean {
  return sessao.modulos.includes(modulo);
}

export function temPermissaoSessao(
  sessao: RespostaSessao,
  modulo: string,
  acao: AcaoPermissaoSistema,
): boolean {
  if (!moduloAtivoSessao(sessao, modulo)) {
    return false;
  }
  if (perfilTemAcessoTotal(sessao.usuario.perfil, modulo)) {
    return true;
  }
  if (sessao.usuario.perfil === "comercial" && MODULOS_FIN_ADM.has(modulo)) {
    return false;
  }
  const acoes = sessao.permissoes?.[modulo] ?? [];
  if (acao === "ler") {
    return acoes.includes("ler") || acoes.includes("escrever") || acoes.includes("gerenciar");
  }
  if (acao === "escrever") {
    return acoes.includes("escrever") || acoes.includes("gerenciar");
  }
  return acoes.includes("gerenciar");
}

export async function obterSessao(): Promise<RespostaSessao> {
  const sessao = await requisitarApi<RespostaSessao>("/auth/sessao");
  definirTokenCsrf(sessao.csrf);
  return sessao;
}

export async function fazerLogout(): Promise<void> {
  await requisitarApi("/auth/logout", { metodo: "POST" });
  definirTokenCsrf(null);
}

export async function buscarGlobal(
  q: string,
  limite = 10,
): Promise<{ dados: ItemBuscaGlobalDto[]; total: number }> {
  const qs = new URLSearchParams({ q, limite: String(limite) });
  return requisitarApi<{ dados: ItemBuscaGlobalDto[]; total: number }>(`/busca?${qs.toString()}`);
}

export interface AvisoResumoDto {
  id: number;
  tipo: string;
  mensagem: string;
  link: string | null;
  lido_em: string | null;
  criado_em: string;
}

export async function obterContadorAvisos(): Promise<{ nao_lidos: number }> {
  return requisitarApi<{ nao_lidos: number }>("/avisos/contador");
}

export async function listarAvisosResumo(limite = 5): Promise<{
  dados: AvisoResumoDto[];
  nao_lidos: number;
  total: number;
}> {
  return requisitarApi(`/avisos?lido=false&pagina=1&limite=${String(limite)}`);
}

export async function marcarTodosAvisosLidos(): Promise<{ marcados: number }> {
  return requisitarApi("/avisos/lidos", { metodo: "POST" });
}
