import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
  type OnModuleInit,
} from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { HealthController } from "./health/health.controller.js";
import {
  type ModuleManifest,
  ModuloAtivoGuard,
  ModulosRegistryService,
} from "./nucleo/modulos.registry.js";
import { BancoModule } from "./shared-kernel/banco.module.js";
import { CorrelacaoMiddleware } from "./shared-kernel/correlacao.middleware.js";

export const MANIFESTO_NUCLEO: ModuleManifest = {
  nome: "nucleo",
  dependeDe: [],
  permissoes: [],
  rotas: [{ metodo: "GET", caminho: "/api/v1/health", publica: true }],
};

@Module({
  imports: [BancoModule],
  controllers: [HealthController],
  providers: [ModulosRegistryService, { provide: APP_GUARD, useClass: ModuloAtivoGuard }],
  exports: [ModulosRegistryService],
})
export class AppModule implements NestModule, OnModuleInit {
  constructor(private readonly modulosRegistry: ModulosRegistryService) {}

  onModuleInit(): void {
    this.modulosRegistry.registrarManifestos([MANIFESTO_NUCLEO]);
  }

  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelacaoMiddleware).forRoutes("*");
  }
}
