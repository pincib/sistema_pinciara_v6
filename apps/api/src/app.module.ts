import {
  Inject,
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
import { NucleoModule } from "./nucleo/nucleo.module.js";
import { BancoModule } from "./shared-kernel/banco.module.js";
import { CorrelacaoMiddleware } from "./shared-kernel/correlacao.middleware.js";

export const MANIFESTO_NUCLEO: ModuleManifest = {
  nome: "nucleo",
  dependeDe: [],
  permissoes: [
    {
      acao: "ler",
      padrao: { gestor: true, financeiro: false, administrativo: false, comercial: false },
    },
    {
      acao: "gerenciar",
      padrao: { gestor: true, financeiro: false, administrativo: false, comercial: false },
    },
  ],
  rotas: [
    { metodo: "GET", caminho: "/api/v1/health", publica: true },
    {
      metodo: "GET",
      caminho: "/api/v1/usuarios",
      modulo: "nucleo",
      acao: "ler",
      somenteGestor: true,
    },
    { metodo: "POST", caminho: "/api/v1/usuarios", modulo: "nucleo", acao: "gerenciar" },
    { metodo: "PATCH", caminho: "/api/v1/usuarios/:id", modulo: "nucleo", acao: "gerenciar" },
    { metodo: "POST", caminho: "/api/v1/usuarios/:id/ativar", modulo: "nucleo", acao: "gerenciar" },
    {
      metodo: "POST",
      caminho: "/api/v1/usuarios/:id/desativar",
      modulo: "nucleo",
      acao: "gerenciar",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/usuarios/:id/senha-temporaria",
      modulo: "nucleo",
      acao: "gerenciar",
    },
  ],
};

@Module({
  imports: [BancoModule, NucleoModule],
  controllers: [HealthController],
  providers: [ModulosRegistryService, { provide: APP_GUARD, useClass: ModuloAtivoGuard }],
  exports: [ModulosRegistryService],
})
export class AppModule implements NestModule, OnModuleInit {
  constructor(
    @Inject(ModulosRegistryService) private readonly modulosRegistry: ModulosRegistryService,
  ) {}

  onModuleInit(): void {
    this.modulosRegistry.registrarManifestos([MANIFESTO_NUCLEO]);
  }

  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelacaoMiddleware).forRoutes("*");
  }
}
