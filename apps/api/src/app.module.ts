import {
  Inject,
  type MiddlewareConsumer,
  Module,
  type NestModule,
  type OnModuleInit,
} from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { MANIFESTO_AJUDA } from "./ajuda/ajuda.manifesto.js";
import { AjudaModule } from "./ajuda/ajuda.module.js";
import { MANIFESTO_ANEXOS } from "./anexos/anexos.manifesto.js";
import { AnexosModule } from "./anexos/anexos.module.js";
import { MANIFESTO_AVISOS } from "./avisos/avisos.manifesto.js";
import { AvisosModule } from "./avisos/avisos.module.js";
import { MANIFESTO_CADASTROS } from "./cadastros/cadastros.manifesto.js";
import { CadastrosModule } from "./cadastros/cadastros.module.js";
import { MANIFESTO_COMERCIAL } from "./comercial/comercial.manifesto.js";
import { ComercialModule } from "./comercial/comercial.module.js";
import { MANIFESTO_CONCILIACAO } from "./conciliacao/conciliacao.manifesto.js";
import { ConciliacaoModule } from "./conciliacao/conciliacao.module.js";
import { MANIFESTO_CONTRATOS } from "./contratos/contratos.manifesto.js";
import { ContratosModule } from "./contratos/contratos.module.js";
import { MANIFESTO_FINANCEIRO } from "./financeiro/financeiro.manifesto.js";
import { FinanceiroModule } from "./financeiro/financeiro.module.js";
import { HealthController } from "./health/health.controller.js";
import { MANIFESTO_INDICADORES } from "./indicadores/indicadores.manifesto.js";
import { IndicadoresModule } from "./indicadores/indicadores.module.js";
import { MANIFESTO_INTEGRACOES } from "./integracoes/integracoes.manifesto.js";
import { IntegracoesModule } from "./integracoes/integracoes.module.js";
import { MANIFESTO_JOBS } from "./jobs/jobs.manifesto.js";
import { JobsModule } from "./jobs/jobs.module.js";
import { MANIFESTO_NEGOCIOS } from "./negocios/negocios.manifesto.js";
import { NegociosModule } from "./negocios/negocios.module.js";
import { SessaoGuard } from "./nucleo/auth/sessao.guard.js";
import {
  type ModuleManifest,
  ModuloAtivoGuard,
  ModulosRegistryService,
} from "./nucleo/modulos.registry.js";
import { NucleoModule } from "./nucleo/nucleo.module.js";
import { PermissoesGuard } from "./nucleo/perfis/permissoes.guard.js";
import { MANIFESTO_OPERACOES } from "./operacoes/operacoes.manifesto.js";
import { OperacoesModule } from "./operacoes/operacoes.module.js";
import { MANIFESTO_PLACAS } from "./placas/placas.manifesto.js";
import { PlacasModule } from "./placas/placas.module.js";
import { MANIFESTO_PRODUTIVIDADE } from "./produtividade/produtividade.manifesto.js";
import { ProdutividadeModule } from "./produtividade/produtividade.module.js";
import { BancoModule } from "./shared-kernel/banco.module.js";
import { CorrelacaoMiddleware } from "./shared-kernel/correlacao.middleware.js";
import { RateLimitGuard } from "./shared-kernel/rate-limit.guard.js";
import { RelogioModule } from "./shared-kernel/relogio.js";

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
    { metodo: "POST", caminho: "/api/v1/auth/login", publica: true },
    { metodo: "POST", caminho: "/api/v1/auth/logout", somenteSessao: true },
    { metodo: "GET", caminho: "/api/v1/auth/sessao", somenteSessao: true },
    { metodo: "POST", caminho: "/api/v1/auth/trocar-senha", somenteSessao: true },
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
    { metodo: "GET", caminho: "/api/v1/perfis/matriz", modulo: "nucleo", acao: "gerenciar" },
    { metodo: "PUT", caminho: "/api/v1/perfis/matriz", modulo: "nucleo", acao: "gerenciar" },
    { metodo: "GET", caminho: "/api/v1/auditoria", modulo: "nucleo", acao: "gerenciar" },
    { metodo: "GET", caminho: "/api/v1/campos-personalizados", modulo: "nucleo", acao: "ler" },
    {
      metodo: "POST",
      caminho: "/api/v1/campos-personalizados",
      modulo: "nucleo",
      acao: "gerenciar",
    },
    {
      metodo: "PATCH",
      caminho: "/api/v1/campos-personalizados/:id",
      modulo: "nucleo",
      acao: "gerenciar",
    },
    { metodo: "GET", caminho: "/api/v1/listas/:lista", modulo: "nucleo", acao: "ler" },
    { metodo: "POST", caminho: "/api/v1/listas/:lista", modulo: "nucleo", acao: "gerenciar" },
    {
      metodo: "PATCH",
      caminho: "/api/v1/listas/:lista/:id",
      modulo: "nucleo",
      acao: "gerenciar",
    },
    { metodo: "GET", caminho: "/api/v1/configuracoes/cadastros", modulo: "nucleo", acao: "ler" },
    {
      metodo: "PUT",
      caminho: "/api/v1/configuracoes/cadastros",
      modulo: "nucleo",
      acao: "gerenciar",
    },
    { metodo: "GET", caminho: "/api/v1/modulos", modulo: "nucleo", acao: "ler" },
    {
      metodo: "POST",
      caminho: "/api/v1/modulos/:nome/ativar",
      modulo: "nucleo",
      acao: "gerenciar",
    },
    {
      metodo: "POST",
      caminho: "/api/v1/modulos/:nome/desativar",
      modulo: "nucleo",
      acao: "gerenciar",
    },
    { metodo: "GET", caminho: "/api/v1/lixeira", somenteSessao: true },
    { metodo: "POST", caminho: "/api/v1/lixeira/esvaziar", modulo: "nucleo", acao: "gerenciar" },
    { metodo: "POST", caminho: "/api/v1/lixeira/:entidade/:id/restaurar", somenteSessao: true },
    { metodo: "DELETE", caminho: "/api/v1/lixeira/:entidade/:id", somenteSessao: true },
    { metodo: "GET", caminho: "/api/v1/busca", somenteSessao: true },
    { metodo: "GET", caminho: "/api/v1/exportacoes/:listagem", somenteSessao: true },
  ],
};

@Module({
  imports: [
    RelogioModule,
    BancoModule,
    NucleoModule,
    CadastrosModule,
    PlacasModule,
    AnexosModule,
    ContratosModule,
    FinanceiroModule,
    ConciliacaoModule,
    IntegracoesModule,
    ComercialModule,
    OperacoesModule,
    ProdutividadeModule,
    IndicadoresModule,
    NegociosModule,
    AvisosModule,
    AjudaModule,
    JobsModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: SessaoGuard },
    { provide: APP_GUARD, useClass: ModuloAtivoGuard },
    { provide: APP_GUARD, useClass: PermissoesGuard },
  ],
  exports: [
    NucleoModule,
    CadastrosModule,
    PlacasModule,
    AnexosModule,
    ContratosModule,
    FinanceiroModule,
    ConciliacaoModule,
    IntegracoesModule,
    ComercialModule,
    OperacoesModule,
    ProdutividadeModule,
    IndicadoresModule,
    NegociosModule,
    AvisosModule,
    AjudaModule,
    JobsModule,
  ],
})
export class AppModule implements NestModule, OnModuleInit {
  constructor(
    @Inject(ModulosRegistryService) private readonly modulosRegistry: ModulosRegistryService,
  ) {}

  onModuleInit(): void {
    this.modulosRegistry.registrarManifestos([
      MANIFESTO_NUCLEO,
      MANIFESTO_CADASTROS,
      MANIFESTO_PLACAS,
      MANIFESTO_ANEXOS,
      MANIFESTO_CONTRATOS,
      MANIFESTO_FINANCEIRO,
      MANIFESTO_CONCILIACAO,
      MANIFESTO_INTEGRACOES,
      MANIFESTO_COMERCIAL,
      MANIFESTO_OPERACOES,
      MANIFESTO_PRODUTIVIDADE,
      MANIFESTO_INDICADORES,
      MANIFESTO_NEGOCIOS,
      MANIFESTO_AVISOS,
      MANIFESTO_AJUDA,
      MANIFESTO_JOBS,
    ]);
  }

  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelacaoMiddleware).forRoutes("*");
  }
}
