import { randomUUID } from "node:crypto";
import { Injectable, type NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { registrarLog } from "./logger.js";

const REGEX_CORRELACAO_SEGURA = /^[a-zA-Z0-9_-]{1,64}$/;

export interface RequisicaoComContexto extends Request {
  correlacaoId?: string;
  usuarioId?: number;
}

@Injectable()
export class CorrelacaoMiddleware implements NestMiddleware {
  use(req: RequisicaoComContexto, res: Response, next: NextFunction): void {
    const cabecalho = req.header("x-correlation-id")?.trim();
    const correlacao =
      cabecalho && REGEX_CORRELACAO_SEGURA.test(cabecalho) ? cabecalho : randomUUID();
    req.correlacaoId = correlacao;
    res.setHeader("X-Correlation-Id", correlacao);

    // Cabeçalhos básicos de segurança da API (01 §10.4)
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
    res.setHeader("X-XSS-Protection", "1; mode=block");
    res.setHeader("X-Download-Options", "noopen");
    if (process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL)) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }

    const inicio = Date.now();
    res.on("finish", () => {
      if (process.env.NODE_ENV === "test") {
        return;
      }
      registrarLog({
        nivel: res.statusCode >= 500 ? "error" : "info",
        mensagem: "requisicao_concluida",
        correlacao,
        usuario_id: req.usuarioId,
        rota: `${req.method} ${req.originalUrl}`,
        status: res.statusCode,
        duracao_ms: Date.now() - inicio,
      });
    });

    next();
  }
}
