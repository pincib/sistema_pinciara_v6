import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  Inject,
  Post,
  Req,
  Res,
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

// shortcut: rate limit em memória por instância, migrar para Postgres/Redis se escalar Cloud Run
const JANELA_RATE_LIMIT_MS = 15 * 60 * 1000;
const MAX_TENTATIVAS_AUTH = 10;
const tentativasAuth = new Map<string, number[]>();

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
  if (tentativasAuth.size > 5000) {
    tentativasAuth.clear();
  }
  tentativasAuth.set(chave, recentes);
}

export function limparRateLimitAuth(): void {
  tentativasAuth.clear();
}

@Controller("auth")
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Post("login")
  @RotaPublica()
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
    verificarRateLimitAuth(`login:${ip ?? "desconhecido"}`);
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
  @HttpCode(200)
  async trocarSenha(
    @Body(new ZodValidationPipe(TrocarSenhaSchema)) corpo: TrocarSenhaInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<{ ok: boolean }> {
    if (!req.sessao || !req.usuario) {
      throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
    }
    verificarRateLimitAuth(`trocar-senha:${req.ip ?? "desconhecido"}:${req.usuario.id}`);
    await this.authService.trocarSenha({
      usuarioId: req.usuario.id,
      sessaoHashAtual: req.sessao.idHash,
      senhaAtual: corpo.senhaAtual,
      senhaNova: corpo.senhaNova,
      ip: req.ip ?? null,
    });
    return { ok: true };
  }
}
