import { randomUUID } from "node:crypto";
import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException } from "@nestjs/common";
import { type CodigoErroDominio, DominioErro, mapearErroTriggerPostgres } from "@pinciara/shared";
import type { Response } from "express";
import type { RequisicaoComContexto } from "./correlacao.middleware.js";
import { registrarLog } from "./logger.js";

function codigoPorStatusHttp(status: number): CodigoErroDominio {
  switch (status) {
    case 400:
      return "VALIDACAO";
    case 401:
      return "NAO_AUTENTICADO";
    case 403:
      return "SEM_PERMISSAO";
    case 404:
      return "NAO_ENCONTRADO";
    case 409:
      return "CONFLITO_VERSAO";
    case 422:
      return "REGRA_NEGOCIO";
    case 423:
      return "MES_FECHADO";
    case 503:
      return "DESLIGADO";
    default:
      return "ERRO_INTERNO";
  }
}

function extrairErroPostgresTrigger(excecao: unknown): DominioErro | null {
  if (typeof excecao !== "object" || excecao === null) {
    return null;
  }
  const reg = excecao as { code?: unknown; message?: unknown };
  if (reg.code === "P0001" && typeof reg.message === "string") {
    return mapearErroTriggerPostgres(reg.message);
  }
  return null;
}

@Catch()
export class FiltroExcecoesGlobal implements ExceptionFilter {
  catch(excecao: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<RequisicaoComContexto>();
    const res = ctx.getResponse<Response>();
    const correlacao = req.correlacaoId ?? randomUUID();

    res.setHeader("Cache-Control", "no-store");

    const erroTrigger = extrairErroPostgresTrigger(excecao);
    const erroResolvido = erroTrigger ?? excecao;

    if (erroResolvido instanceof DominioErro) {
      res.status(erroResolvido.status).json({
        erro: {
          codigo: erroResolvido.codigo,
          mensagem: erroResolvido.message,
          ...(erroResolvido.campos ? { campos: erroResolvido.campos } : {}),
          ...(erroResolvido.detalhes ? { detalhes: erroResolvido.detalhes } : {}),
          correlacao,
        },
      });
      return;
    }

    if (
      typeof erroResolvido === "object" &&
      erroResolvido !== null &&
      ((erroResolvido as { status?: unknown }).status === 413 ||
        (erroResolvido as { statusCode?: unknown }).statusCode === 413 ||
        (erroResolvido as { type?: unknown }).type === "entity.too.large")
    ) {
      res.status(413).json({
        erro: {
          codigo: "VALIDACAO",
          mensagem: "Payload excede o limite permitido",
          correlacao,
        },
      });
      return;
    }

    if (
      erroResolvido instanceof SyntaxError &&
      "status" in erroResolvido &&
      (erroResolvido as { status?: unknown }).status === 400
    ) {
      res.status(400).json({
        erro: {
          codigo: "VALIDACAO",
          mensagem: "JSON inválido",
          correlacao,
        },
      });
      return;
    }

    if (
      erroResolvido instanceof HttpException ||
      (typeof erroResolvido === "object" &&
        erroResolvido !== null &&
        "getStatus" in erroResolvido &&
        typeof (erroResolvido as { getStatus?: unknown }).getStatus === "function")
    ) {
      const httpExc = erroResolvido as HttpException;
      const status = httpExc.getStatus();
      const codigo = codigoPorStatusHttp(status);
      const ehErroJson =
        status === 400 &&
        (httpExc.cause instanceof SyntaxError || /JSON/i.test(httpExc.message ?? ""));
      const mensagem =
        status >= 500
          ? "Erro interno do servidor"
          : status === 404
            ? "Recurso não encontrado"
            : ehErroJson
              ? "JSON inválido"
              : (httpExc.message ?? "Requisição inválida");
      res.status(status).json({
        erro: {
          codigo,
          mensagem,
          correlacao,
        },
      });
      return;
    }

    registrarLog({
      nivel: "error",
      mensagem: "erro_nao_tratado",
      correlacao,
      usuario_id: req.usuarioId,
      rota: `${req.method} ${req.originalUrl}`,
      status: 500,
      detalhe:
        excecao instanceof Error
          ? { nome: excecao.name, mensagem: excecao.message, stack: excecao.stack }
          : String(excecao),
    });

    res.status(500).json({
      erro: {
        codigo: "ERRO_INTERNO",
        mensagem: "Erro interno do servidor",
        correlacao,
      },
    });
  }
}
