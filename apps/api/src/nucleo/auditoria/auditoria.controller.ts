import { Controller, Get, Inject, Query } from "@nestjs/common";
import { type FiltroAuditoriaInput, FiltroAuditoriaSchema } from "@pinciara/shared";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { Modulo, Permite, RestritoAGestor } from "../modulos.registry.js";
import { AuditoriaService } from "./auditoria.service.js";

@Modulo("nucleo")
@RestritoAGestor()
@Controller("auditoria")
export class AuditoriaController {
  constructor(@Inject(AuditoriaService) private readonly auditoria: AuditoriaService) {}

  @Get()
  @Permite("nucleo", "gerenciar")
  async listar(@Query(new ZodValidationPipe(FiltroAuditoriaSchema)) filtros: FiltroAuditoriaInput) {
    return this.auditoria.listar(filtros);
  }
}
