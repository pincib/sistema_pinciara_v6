import { timingSafeEqual } from "node:crypto";
import { type CanActivate, type ExecutionContext, Inject, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { DominioErro } from "@pinciara/shared";
import type { RequisicaoComContexto } from "../../shared-kernel/correlacao.middleware.js";
import {
  CHAVE_PERMISSAO_ROTA,
  CHAVE_SENHA_TEMPORARIA,
  type DeclaracaoPermissao,
} from "../modulos.registry.js";
import { AuthService, NOME_COOKIE_SESSAO } from "./auth.service.js";
import type { SessaoAutenticada } from "./sessoes.repository.js";

export interface RequisicaoAutenticada extends RequisicaoComContexto {
  sessao?: SessaoAutenticada;
  usuario?: SessaoAutenticada["usuario"];
}

const METODOS_MUTACAO = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function extrairCookie(cabecalhoCookie: string | undefined, nome: string): string | null {
  if (!cabecalhoCookie) {
    return null;
  }
  const partes = cabecalhoCookie.split(";");
  for (const parte of partes) {
    const idx = parte.indexOf("=");
    if (idx <= 0) {
      continue;
    }
    const chave = parte.slice(0, idx).trim();
    if (chave === nome) {
      return decodeURIComponent(parte.slice(idx + 1).trim());
    }
  }
  return null;
}

function compararSegredoConstante(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length || bufA.length === 0) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

const TTL_CACHE_SESSAO_MS = 5_000;
const cacheSessaoGlobal = new Map<string, { sessao: SessaoAutenticada; expiraEm: number }>();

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

@Injectable()
export class SessaoGuard implements CanActivate {
  private readonly cacheSessao = cacheSessaoGlobal;

  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const handler = context.getHandler();
    const classe = context.getClass();

    const permissao = this.reflector.getAllAndOverride<DeclaracaoPermissao | undefined>(
      CHAVE_PERMISSAO_ROTA,
      [handler, classe],
    );
    if (!permissao) {
      throw new DominioErro("SEM_PERMISSAO", "Rota sem permissão declarada");
    }

    if (permissao.tipo === "publica") {
      return true;
    }

    const req = context.switchToHttp().getRequest<RequisicaoAutenticada>();

    if (permissao.tipo === "cron") {
      const segredoEsperado = process.env.CRON_SECRET?.trim() ?? "";
      const authHeader = req.header("authorization") ?? "";
      const tokenBearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      if (!compararSegredoConstante(tokenBearer, segredoEsperado)) {
        throw new DominioErro("NAO_AUTENTICADO", "Segredo de cron inválido");
      }
      return true;
    }

    const tokenSessao = extrairCookie(req.headers.cookie, NOME_COOKIE_SESSAO);
    if (!tokenSessao) {
      throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
    }

    const usarCache = process.env.NODE_ENV !== "test";
    const agora = Date.now();
    const emCache = usarCache ? this.cacheSessao.get(tokenSessao) : undefined;
    const sessao =
      emCache && emCache.expiraEm > agora
        ? emCache.sessao
        : await this.authService.autenticarPorToken(tokenSessao);
    if (!sessao) {
      if (usarCache) {
        this.cacheSessao.delete(tokenSessao);
      }
      throw new DominioErro("NAO_AUTENTICADO", "Sessão inválida ou expirada");
    }
    if (usarCache && (!emCache || emCache.expiraEm <= agora)) {
      if (this.cacheSessao.size > 500) {
        this.cacheSessao.clear();
      }
      this.cacheSessao.set(tokenSessao, { sessao, expiraEm: agora + TTL_CACHE_SESSAO_MS });
    }

    req.sessao = sessao;
    req.usuario = sessao.usuario;
    req.usuarioId = sessao.usuario.id;

    if (METODOS_MUTACAO.has(req.method.toUpperCase())) {
      const csrfHeader = req.header("x-csrf-token") ?? "";
      if (!compararSegredoConstante(csrfHeader, sessao.csrf)) {
        throw new DominioErro("CSRF_INVALIDO", "Token CSRF inválido");
      }
    }

    const permiteComSenhaTemp = this.reflector.getAllAndOverride<boolean | undefined>(
      CHAVE_SENHA_TEMPORARIA,
      [handler, classe],
    );
    if (sessao.usuario.trocar_senha && !permiteComSenhaTemp) {
      throw new DominioErro("SEM_PERMISSAO", "Troca obrigatória de senha pendente");
    }

    return true;
  }
}
