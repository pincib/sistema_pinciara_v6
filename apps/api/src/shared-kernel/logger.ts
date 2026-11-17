import { sanitizarParaAuditoria } from "@pinciara/shared";

export type NivelLog = "info" | "warn" | "error";

export interface EntradaLog {
  nivel: NivelLog;
  mensagem: string;
  correlacao?: string | undefined;
  usuario_id?: number | undefined;
  rota?: string | undefined;
  status?: number | undefined;
  duracao_ms?: number | undefined;
  detalhe?: unknown;
}

export function registrarLog(entrada: EntradaLog): void {
  const payload = {
    timestamp: new Date().toISOString(),
    nivel: entrada.nivel,
    mensagem: entrada.mensagem,
    ...(entrada.correlacao !== undefined ? { correlacao: entrada.correlacao } : {}),
    ...(entrada.usuario_id !== undefined ? { usuario_id: entrada.usuario_id } : {}),
    ...(entrada.rota !== undefined ? { rota: entrada.rota } : {}),
    ...(entrada.status !== undefined ? { status: entrada.status } : {}),
    ...(entrada.duracao_ms !== undefined ? { duracao_ms: entrada.duracao_ms } : {}),
    ...(entrada.detalhe !== undefined ? { detalhe: sanitizarParaAuditoria(entrada.detalhe) } : {}),
  };
  const linha = JSON.stringify(payload);
  if (entrada.nivel === "error") {
    console.error(linha);
  } else {
    console.log(linha);
  }
}
