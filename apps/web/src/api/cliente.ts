import type {
  AcaoPermissaoSistema,
  CodigoErroDominio,
  ItemBuscaGlobalDto,
  PerfilUsuario,
} from "@pinciara/shared";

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
  if (sessao.usuario.perfil === "gestor") {
    return true;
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
