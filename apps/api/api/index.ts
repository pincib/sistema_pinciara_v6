import type { IncomingMessage, ServerResponse } from "node:http";
import { criarAplicacaoNest } from "../src/app.factory.js";

type HandlerHttp = (req: IncomingMessage, res: ServerResponse) => void;

let handlerEmCache: Promise<HandlerHttp> | null = null;

async function obterHandler(): Promise<HandlerHttp> {
  if (!handlerEmCache) {
    handlerEmCache = (async () => {
      const app = await criarAplicacaoNest();
      await app.init();
      return app.getHttpAdapter().getInstance() as HandlerHttp;
    })().catch((erro: unknown) => {
      handlerEmCache = null;
      throw erro;
    });
  }
  return handlerEmCache;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const expressApp = await obterHandler();
    expressApp(req, res);
  } catch (erro: unknown) {
    console.error("Erro na funcao serverless:", erro);
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(
      JSON.stringify({
        erro: {
          codigo: "ERRO_INTERNO",
          mensagem: "Erro interno do servidor",
        },
      }),
    );
  }
}
