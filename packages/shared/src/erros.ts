export type CodigoErroDominio =
  | "VALIDACAO"
  | "NAO_AUTENTICADO"
  | "CSRF_INVALIDO"
  | "SEM_PERMISSAO"
  | "NAO_ENCONTRADO"
  | "CONFLITO_VERSAO"
  | "DEPENDENCIA"
  | "REGRA_NEGOCIO"
  | "MES_FECHADO"
  | "DESLIGADO"
  | "ERRO_INTERNO";

export const STATUS_POR_CODIGO_ERRO: Record<CodigoErroDominio, number> = {
  VALIDACAO: 400,
  NAO_AUTENTICADO: 401,
  CSRF_INVALIDO: 403,
  SEM_PERMISSAO: 403,
  NAO_ENCONTRADO: 404,
  CONFLITO_VERSAO: 409,
  DEPENDENCIA: 409,
  REGRA_NEGOCIO: 422,
  MES_FECHADO: 423,
  DESLIGADO: 503,
  ERRO_INTERNO: 500,
};

export interface OpcoesDominioErro {
  campos?: Record<string, string> | undefined;
  detalhes?: Record<string, unknown> | undefined;
}

export class DominioErro extends Error {
  readonly codigo: CodigoErroDominio;
  readonly status: number;
  readonly campos: Record<string, string> | undefined;
  readonly detalhes: Record<string, unknown> | undefined;

  constructor(codigo: CodigoErroDominio, mensagem: string, opcoes?: OpcoesDominioErro) {
    super(mensagem);
    this.name = "DominioErro";
    this.codigo = codigo;
    this.status = STATUS_POR_CODIGO_ERRO[codigo];
    this.campos = opcoes?.campos;
    this.detalhes = opcoes?.detalhes;
  }
}

const CODIGOS_TRIGGER = new Set<string>(Object.keys(STATUS_POR_CODIGO_ERRO));

/**
 * Converte mensagens no formato `CODIGO: texto` vindas de triggers SQL (`SQLSTATE P0001`).
 */
export function mapearErroTriggerPostgres(mensagem: string): DominioErro | null {
  const separador = mensagem.indexOf(":");
  if (separador <= 0) {
    return null;
  }
  const prefixo = mensagem.slice(0, separador).trim();
  if (!CODIGOS_TRIGGER.has(prefixo)) {
    return null;
  }
  const detalhe = mensagem.slice(separador + 1).trim();
  return new DominioErro(
    prefixo as CodigoErroDominio,
    detalhe.length > 0 ? detalhe : "Regra de banco violada",
  );
}
