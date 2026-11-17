import { Body, Controller, Get, Inject, Put } from "@nestjs/common";
import {
  type AtualizarMatrizPermissoesInput,
  AtualizarMatrizPermissoesSchema,
} from "@pinciara/shared";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { Modulo, Permite, RestritoAGestor } from "../modulos.registry.js";
import { PermissoesService } from "./permissoes.service.js";

@Modulo("nucleo")
@RestritoAGestor()
@Controller("perfis")
export class PerfisController {
  constructor(@Inject(PermissoesService) private readonly permissoes: PermissoesService) {}

  @Get("matriz")
  @Permite("nucleo", "gerenciar")
  async obterMatriz() {
    return this.permissoes.obterMatriz();
  }

  @Put("matriz")
  @Permite("nucleo", "gerenciar")
  async atualizarMatriz(
    @Body(new ZodValidationPipe(AtualizarMatrizPermissoesSchema))
    corpo: AtualizarMatrizPermissoesInput,
  ) {
    return this.permissoes.atualizarMatriz(corpo.itens);
  }
}
