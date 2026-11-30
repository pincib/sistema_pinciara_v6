import {
  Body,
  type CanActivate,
  Controller,
  type ExecutionContext,
  Get,
  HttpCode,
  HttpException,
  Inject,
  Injectable,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { DominioErro, LoginSchema, TrocarSenhaSchema } from "@pinciara/shared";
import type { Response } from "express";
import type { z } from "zod";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { PermiteComSenhaTemporaria, RotaPublica, SomenteSessao } from "../modulos.registry.js";
import type { UsuarioPublico } from "../usuarios/usuarios.repository.js";
import { AuthService, HORAS_EXPIRACAO_SESSAO, NOME_COOKIE_SESSAO } from "./auth.service.js";
import type { RequisicaoAutenticada } from "./sessao.guard.js";

type LoginInput = z.infer<typeof LoginSchema>;
type TrocarSenhaInput = z.infer<typeof TrocarSenhaSchema>;

function opcoesCookieSessao(): {
  httpOnly: boolean;
  sameSite: "lax";
  path: string;
  secure: boolean;
  maxAge: number;
} {
  const emProducao = process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: emProducao,
    maxAge: HORAS_EXPIRACAO_SESSAO * 3600 * 1000,
  };
}

// Rate limit deslizante em memória com poda por janela e eviction FIFO (sem clear global).
const JANELA_RATE_LIMIT_MS = 15 * 60 * 1000;
const MAX_TENTATIVAS_AUTH = 10;
const MAX_CHAVES_RATE_LIMIT = 5000;
const tentativasAuth = new Map<string, number[]>();

function podarEntradasRateLimit(inicioJanela: number): void {
  for (const [k, lista] of tentativasAuth) {
    const ativas = lista.filter((t) => t > inicioJanela);
    if (ativas.length === 0) {
      tentativasAuth.delete(k);
    } else if (ativas.length !== lista.length) {
      tentativasAuth.set(k, ativas);
    }
  }
  while (tentativasAuth.size >= MAX_CHAVES_RATE_LIMIT) {
    const maisAntiga = tentativasAuth.keys().next().value;
    if (maisAntiga === undefined) break;
    tentativasAuth.delete(maisAntiga);
  }
}

export function verificarRateLimitAuth(chave: string, agora?: number): void {
  if (process.env.NODE_ENV === "test" && agora === undefined) {
    return;
  }
  const instante = agora ?? Date.now();
  const inicioJanela = instante - JANELA_RATE_LIMIT_MS;
  const recentes = (tentativasAuth.get(chave) ?? []).filter((t) => t > inicioJanela);
  if (recentes.length >= MAX_TENTATIVAS_AUTH) {
    tentativasAuth.set(chave, recentes);
    throw new HttpException("Muitas tentativas. Tente novamente mais tarde.", 429);
  }
  recentes.push(instante);
  if (!tentativasAuth.has(chave) && tentativasAuth.size >= MAX_CHAVES_RATE_LIMIT) {
    podarEntradasRateLimit(inicioJanela);
  }
  // Reinsere para manter ordem de uso recente (LRU/FIFO eviction).
  tentativasAuth.delete(chave);
  tentativasAuth.set(chave, recentes);
}

export function limparRateLimitAuth(): void {
  tentativasAuth.clear();
}

/**
 * Guard executado antes dos pipes de validação para aplicar rate limit por IP e por e-mail
 * antes de qualquer parse/sanitização do corpo em /auth/login e /auth/trocar-senha.
 */
@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RequisicaoAutenticada & { body?: unknown }>();
    const ip = req.ip ?? "desconhecido";
    const caminho = req.path ?? req.originalUrl ?? "";
    if (caminho.endsWith("/trocar-senha")) {
      const uid = req.usuario?.id ?? "anon";
      verificarRateLimitAuth(`trocar-senha:${ip}:${uid}`);
      return true;
    }
    verificarRateLimitAuth(`login:ip:${ip}`);
    if (req.body && typeof req.body === "object" && "email" in req.body) {
      const rawEmail = (req.body as { email?: unknown }).email;
      if (typeof rawEmail === "string" && rawEmail.length <= 254) {
        const emailNorm = rawEmail.trim().toLowerCase();
        if (emailNorm.length > 0) {
          verificarRateLimitAuth(`login:email:${emailNorm}`);
        }
      }
    }
    return true;
  }
}

@Controller("auth")
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Post("login")
  @RotaPublica()
  @UseGuards(AuthRateLimitGuard)
  @HttpCode(200)
  async login(
    @Body(new ZodValidationPipe(LoginSchema)) corpo: LoginInput,
    @Req() req: RequisicaoAutenticada,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{
    usuario: UsuarioPublico;
    csrf: string;
    modulos: string[];
    permissoes: Record<string, ("ler" | "escrever" | "gerenciar")[]>;
  }> {
    const ip = req.ip ?? null;
    const userAgent = req.header("user-agent") ?? null;
    const resultado = await this.authService.login({
      email: corpo.email,
      senha: corpo.senha,
      ip,
      userAgent,
    });

    res.setHeader("Cache-Control", "no-store");
    res.cookie(NOME_COOKIE_SESSAO, resultado.token, opcoesCookieSessao());

    return {
      usuario: resultado.usuario,
      csrf: resultado.csrf,
      modulos: resultado.modulos,
      permissoes: resultado.permissoes,
    };
  }

  @Post("logout")
  @SomenteSessao()
  @PermiteComSenhaTemporaria()
  @HttpCode(200)
  async logout(
    @Req() req: RequisicaoAutenticada,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ ok: boolean }> {
    if (req.sessao) {
      await this.authService.logout(req.sessao.idHash, {
        usuarioId: req.usuario?.id ?? req.sessao.usuario.id,
        ip: req.ip ?? null,
      });
    }
    const opcoes = opcoesCookieSessao();
    res.clearCookie(NOME_COOKIE_SESSAO, {
      httpOnly: opcoes.httpOnly,
      sameSite: opcoes.sameSite,
      path: opcoes.path,
      secure: opcoes.secure,
    });
    return { ok: true };
  }

  @Get("sessao")
  @SomenteSessao()
  @PermiteComSenhaTemporaria()
  async obterSessao(
    @Req() req: RequisicaoAutenticada,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{
    usuario: UsuarioPublico;
    perfil: UsuarioPublico["perfil"];
    modulos: string[];
    permissoes: Record<string, ("ler" | "escrever" | "gerenciar")[]>;
    csrf: string;
  }> {
    if (!req.sessao) {
      throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
    }
    res.setHeader("Cache-Control", "no-store");
    return this.authService.obterDadosSessao(req.sessao);
  }

  @Post("trocar-senha")
  @SomenteSessao()
  @PermiteComSenhaTemporaria()
  @UseGuards(AuthRateLimitGuard)
  @HttpCode(200)
  async trocarSenha(
    @Body(new ZodValidationPipe(TrocarSenhaSchema)) corpo: TrocarSenhaInput,
    @Req() req: RequisicaoAutenticada,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ ok: boolean; csrf: string }> {
    if (!req.sessao || !req.usuario) {
      throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
    }
    const rotacionada = await this.authService.trocarSenha({
      usuarioId: req.usuario.id,
      sessaoHashAtual: req.sessao.idHash,
      senhaAtual: corpo.senhaAtual,
      senhaNova: corpo.senhaNova,
      ip: req.ip ?? null,
      userAgent: req.header("user-agent") ?? null,
    });
    res.setHeader("Cache-Control", "no-store");
    res.cookie(NOME_COOKIE_SESSAO, rotacionada.token, opcoesCookieSessao());
    return { ok: true, csrf: rotacionada.csrf };
  }
}
