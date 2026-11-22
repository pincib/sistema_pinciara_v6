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
  };
  instanciaHttp.disable?.("x-powered-by");
  instanciaHttp.set?.("trust proxy", 1);
  return app;
}

export async function criarAplicacaoNest(): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, { logger: false });
  return configurarAplicacaoNest(app);
}
