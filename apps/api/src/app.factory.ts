import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { verificarContratoRotasApp } from "./nucleo/modulos.registry.js";
import { FiltroExcecoesGlobal } from "./shared-kernel/filtro-excecoes.js";

export function configurarAplicacaoNest(app: INestApplication): INestApplication {
  verificarContratoRotasApp(app);
  app.setGlobalPrefix("api/v1");
  app.useGlobalFilters(new FiltroExcecoesGlobal());
  const appComParser = app as unknown as {
    useBodyParser?: (tipo: string, opcoes: { limit: string }) => void;
  };
  appComParser.useBodyParser?.("json", { limit: "5mb" });
  const instanciaHttp = app.getHttpAdapter().getInstance() as {
    disable?: (setting: string) => void;
    set?: (setting: string, val: unknown) => void;
    use?: (
      fn: (
        req: unknown,
        res: { setHeader: (k: string, v: string) => void },
        next: () => void,
      ) => void,
    ) => void;
  };
  instanciaHttp.disable?.("x-powered-by");
  instanciaHttp.set?.("trust proxy", 1);
  instanciaHttp.use?.((_req, res, next) => {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });
  return app;
}

export async function criarAplicacaoNest(): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, { logger: false });
  return configurarAplicacaoNest(app);
}
