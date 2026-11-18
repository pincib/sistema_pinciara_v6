import { Body, Controller, Get, Header, Inject, Put, Query, Req } from "@nestjs/common";
import {
  type FiltroGradeQueryInput,
  FiltroGradeQuerySchema,
  type MarcarGradeInput,
  MarcarGradeSchema,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { GradeService } from "./grade.service.js";

@Modulo("financeiro")
@Controller("financeiro")
export class GradeController {
  constructor(@Inject(GradeService) private readonly grade: GradeService) {}

  @Get("grade")
  @Permite("financeiro", "ler")
  @Header("Cache-Control", "no-store")
  async obter(@Query(new ZodValidationPipe(FiltroGradeQuerySchema)) filtro: FiltroGradeQueryInput) {
    return this.grade.obterGrade(filtro.ano);
  }

  @Put("grade/marcas")
  @Permite("financeiro", "escrever")
  @Header("Cache-Control", "no-store")
  async marcar(
    @Body(new ZodValidationPipe(MarcarGradeSchema)) corpo: MarcarGradeInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.grade.marcarCelula(corpo, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
  }
}
