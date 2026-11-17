import { Body, Controller, Get, Header, Inject, Put, Query, Req } from "@nestjs/common";
import {
  type CriarVigenciaIrrfInput,
  CriarVigenciaIrrfSchema,
  type FiltroIrrfQueryInput,
  FiltroIrrfQuerySchema,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite, RestritoAGestor } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { IrrfService } from "./irrf.service.js";

@Modulo("financeiro")
@Controller("financeiro")
export class IrrfController {
  constructor(@Inject(IrrfService) private readonly irrf: IrrfService) {}

  @Get("irrf-faixas")
  @Permite("financeiro", "ler")
  @Header("Cache-Control", "no-store")
  async listar(@Query(new ZodValidationPipe(FiltroIrrfQuerySchema)) filtro: FiltroIrrfQueryInput) {
    return this.irrf.listar(filtro);
  }

  @Put("irrf-faixas")
  @RestritoAGestor()
  @Permite("financeiro", "gerenciar")
  @Header("Cache-Control", "no-store")
  async criarVigencia(
    @Body(new ZodValidationPipe(CriarVigenciaIrrfSchema)) corpo: CriarVigenciaIrrfInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.irrf.criarVigencia(corpo, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
  }
}
