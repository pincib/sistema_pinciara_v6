import { Body, Controller, Get, Inject, Put, Req } from "@nestjs/common";
import {
  type AtualizarMatrizPermissoesInput,
  AtualizarMatrizPermissoesSchema,
} from "@pinciara/shared";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import type { RequisicaoAutenticada } from "../auth/sessao.guard.js";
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
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.permissoes.atualizarMatriz(corpo.itens, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
  }
}
