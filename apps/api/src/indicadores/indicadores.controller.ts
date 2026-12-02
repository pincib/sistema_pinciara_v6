import { Controller, Get, Header, Inject, Query, Req } from "@nestjs/common";
import { DominioErro, type IndicadoresQueryInput, IndicadoresQuerySchema } from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../nucleo/auth/sessao.guard.js";
import {
  Modulo,
  ModulosRegistryService,
  Permite,
  SomenteGestor,
  SomenteSessao,
} from "../nucleo/modulos.registry.js";
import { RELOGIO_TOKEN, type Relogio } from "../shared-kernel/relogio.js";
import { ZodValidationPipe } from "../shared-kernel/zod-validacao.pipe.js";
import { IndicadorAdministrativoService } from "./indicador-administrativo.service.js";
import { IndicadorComercialService } from "./indicador-comercial.service.js";
import { IndicadorFinanceiroService } from "./indicador-financeiro.service.js";
import { IndicadorInicioService } from "./indicador-inicio.service.js";
import { IndicadorProprietariosService } from "./indicador-proprietarios.service.js";
import { resolverPeriodoIndicador } from "./periodo.helper.js";

@Modulo("indicadores")
@Controller("indicadores")
export class IndicadoresController {
  constructor(
    @Inject(IndicadorInicioService) private readonly inicioService: IndicadorInicioService,
    @Inject(IndicadorFinanceiroService)
    private readonly financeiroService: IndicadorFinanceiroService,
    @Inject(IndicadorComercialService) private readonly comercialService: IndicadorComercialService,
    @Inject(IndicadorAdministrativoService)
    private readonly administrativoService: IndicadorAdministrativoService,
    @Inject(IndicadorProprietariosService)
    private readonly proprietariosService: IndicadorProprietariosService,
    @Inject(ModulosRegistryService) private readonly modulos: ModulosRegistryService,
    @Inject(RELOGIO_TOKEN) private readonly relogio: Relogio,
  ) {}

  @Get("inicio")
  @SomenteSessao()
  @Header("Cache-Control", "no-store")
  async inicio(
    @Query(new ZodValidationPipe(IndicadoresQuerySchema)) query: IndicadoresQueryInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    if (!req.usuario) {
      throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
    }
    const periodo = resolverPeriodoIndicador(query, this.relogio.agora());
    return this.inicioService.calcular(periodo, {
      id: req.usuario.id,
      perfil: req.usuario.perfil,
    });
  }

  @Get("financeiro")
  @SomenteGestor()
  @Header("Cache-Control", "no-store")
  async financeiro(
    @Query(new ZodValidationPipe(IndicadoresQuerySchema)) query: IndicadoresQueryInput,
  ) {
    if (!(await this.modulos.estaAtivo("financeiro"))) {
      throw new DominioErro("NAO_ENCONTRADO", "Módulo desativado");
    }
    const periodo = resolverPeriodoIndicador(query, this.relogio.agora());
    return this.financeiroService.calcular(periodo, query.comparar);
  }

  @Get("comercial")
  @Permite("indicador_comercial", "ler")
  @Header("Cache-Control", "no-store")
  async comercial(
    @Query(new ZodValidationPipe(IndicadoresQuerySchema)) query: IndicadoresQueryInput,
  ) {
    const periodo = resolverPeriodoIndicador(query, this.relogio.agora());
    return this.comercialService.calcular(periodo, { comparar: query.comparar });
  }

  @Get("administrativo")
  @Permite("indicador_comercial", "ler")
  @Header("Cache-Control", "no-store")
  async administrativo(
    @Query(new ZodValidationPipe(IndicadoresQuerySchema)) query: IndicadoresQueryInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    // Comercial só vê a "Carteira de Imóveis"; com Contratos/Operações religados vira área Adm.
    if (
      req.usuario?.perfil === "comercial" &&
      ((await this.modulos.estaAtivo("contratos")) || (await this.modulos.estaAtivo("operacoes")))
    ) {
      throw new DominioErro("SEM_PERMISSAO", "Acesso restrito ao gestor");
    }
    const periodo = resolverPeriodoIndicador(query, this.relogio.agora());
    return this.administrativoService.calcular(periodo);
  }

  @Get("proprietarios")
  @Permite("indicador_comercial", "ler")
  @Header("Cache-Control", "no-store")
  async proprietarios() {
    return this.proprietariosService.calcular();
  }
}
