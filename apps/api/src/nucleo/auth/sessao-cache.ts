import type { SessaoAutenticada } from "./sessoes.repository.js";

export const cacheSessaoGlobal = new Map<string, { sessao: SessaoAutenticada; expiraEm: number }>();

export function invalidarCacheSessaoPorHash(idHash: Buffer): void {
  for (const [token, entrada] of cacheSessaoGlobal) {
    if (entrada.sessao.idHash.equals(idHash)) {
      cacheSessaoGlobal.delete(token);
    }
  }
}

export function invalidarCacheSessaoPorUsuario(usuarioId: number): void {
  for (const [token, entrada] of cacheSessaoGlobal) {
    if (entrada.sessao.usuario.id === usuarioId) {
      cacheSessaoGlobal.delete(token);
    }
  }
}
