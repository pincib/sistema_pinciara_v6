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
  const expressApp = await obterHandler();
  expressApp(req, res);
}
