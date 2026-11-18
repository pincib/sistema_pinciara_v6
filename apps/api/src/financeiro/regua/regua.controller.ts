import { Body, Controller, Get, Header, HttpCode, Inject, Post, Query, Req } from "@nestjs/common";
import {
  type ExecutarReguaInput,
  ExecutarReguaSchema,
  type FiltroInadimplenciaInput,
  FiltroInadimplenciaSchema,
  type FiltroReguaInput,
  FiltroReguaSchema,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { ReguaService } from "./regua.service.js";

@Modulo("financeiro")
@Controller("financeiro")
export class ReguaController {
  constructor(@Inject(ReguaService) private readonly regua: ReguaService) {}

  @Get("inadimplencia")
  @Permite("financeiro", "ler")
  @Header("Cache-Control", "no-store")
  async obterInadimplencia(
    @Query(new ZodValidationPipe(FiltroInadimplenciaSchema)) filtro: FiltroInadimplenciaInput,
  ) {
    return this.regua.obterInadimplencia(filtro.data_referencia);
  }

  @Post("regua/executar")
  @HttpCode(200)
  @Permite("financeiro", "escrever")
  @Header("Cache-Control", "no-store")
  async executar(
    @Body(new ZodValidationPipe(ExecutarReguaSchema)) corpo: ExecutarReguaInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.regua.executarRegua(corpo, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
  }

  @Get("regua")
  @Permite("financeiro", "ler")
  @Header("Cache-Control", "no-store")
  async listar(@Query(new ZodValidationPipe(FiltroReguaSchema)) filtro: FiltroReguaInput) {
    return this.regua.listarSimulacoes(filtro);
  }
}
