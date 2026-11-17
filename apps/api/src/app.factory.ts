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
  const instanciaHttp = app.getHttpAdapter().getInstance() as {
    disable?: (setting: string) => void;
  };
  instanciaHttp.disable?.("x-powered-by");
  return app;
}

export async function criarAplicacaoNest(): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, { logger: false });
  return configurarAplicacaoNest(app);
}
