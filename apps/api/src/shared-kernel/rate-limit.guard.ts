import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request, Response } from "express";

export const CHAVE_LIMITE_TAXA = "pinciara:limite_taxa";

export interface OpcoesLimiteTaxa {
  janelaMs: number;
  max: number;
}

export const LimiteTaxa = (opcoes: OpcoesLimiteTaxa) => SetMetadata(CHAVE_LIMITE_TAXA, opcoes);

interface RegistroJanela {
  contagem: number;
  expiraEm: number;
}

const PADRAO_JANELA_MS = 60_000;
const PADRAO_MAX_REQUISICOES = 120;
const MAX_ENTRADAS_MAPA = 10_000;

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly registros = new Map<string, RegistroJanela>();

  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (process.env.NODE_ENV === "test" && process.env.ATIVAR_RATE_LIMIT_TESTE !== "1") {
      return true;
    }

    const opcoes = this.reflector.getAllAndOverride<OpcoesLimiteTaxa | undefined>(
      CHAVE_LIMITE_TAXA,
      [context.getHandler(), context.getClass()],
    ) ?? { janelaMs: PADRAO_JANELA_MS, max: PADRAO_MAX_REQUISICOES };

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    const ip = this.extrairIp(req);
    const rota = `${req.method}:${req.route?.path ?? req.path}`;
    const chave = `${ip}:${rota}`;
    const agora = Date.now();

    const atual = this.registros.get(chave);
    if (!atual || atual.expiraEm <= agora) {
      if (this.registros.size >= MAX_ENTRADAS_MAPA) {
        this.limparExpirados(agora);
      }
      this.registros.set(chave, { contagem: 1, expiraEm: agora + opcoes.janelaMs });
      return true;
    }

    if (atual.contagem >= opcoes.max) {
      const segundosRestantes = Math.max(1, Math.ceil((atual.expiraEm - agora) / 1000));
      res.setHeader("Retry-After", String(segundosRestantes));
      throw new HttpException(
        {
          codigo: "MUITAS_REQUISICOES",
          mensagem: "Muitas requisições. Tente novamente em instantes.",
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    atual.contagem += 1;
    return true;
  }

  private extrairIp(req: Request): string {
    const forwarded = req.header("x-forwarded-for");
    if (forwarded) {
      const primeiro = forwarded.split(",")[0]?.trim();
      if (primeiro) {
        return primeiro;
      }
    }
    return req.ip || "desconhecido";
  }

  private limparExpirados(agora: number): void {
    for (const [chave, registro] of this.registros.entries()) {
      if (registro.expiraEm <= agora) {
        this.registros.delete(chave);
      }
    }
    if (this.registros.size >= MAX_ENTRADAS_MAPA) {
      this.registros.clear();
    }
  }
}
