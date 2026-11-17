import { Body, Controller, Get, Header, Inject, Put, Query, Req } from "@nestjs/common";
import {
  type AtualizarFeriadosInput,
  AtualizarFeriadosSchema,
  type FiltroFeriadosQueryInput,
  FiltroFeriadosQuerySchema,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { FeriadosService } from "./feriados.service.js";

@Modulo("financeiro")
@Controller("financeiro/feriados")
export class FeriadosController {
  constructor(@Inject(FeriadosService) private readonly feriados: FeriadosService) {}

  @Get()
  @Permite("financeiro", "ler")
  @Header("Cache-Control", "no-store")
  async listar(
    @Query(new ZodValidationPipe(FiltroFeriadosQuerySchema)) query: FiltroFeriadosQueryInput,
  ) {
    return this.feriados.listar(query.ano);
  }

  @Put()
  @Permite("financeiro", "gerenciar")
  @Header("Cache-Control", "no-store")
  async atualizar(
    @Body(new ZodValidationPipe(AtualizarFeriadosSchema)) corpo: AtualizarFeriadosInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.feriados.atualizar(corpo, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
  }
}
