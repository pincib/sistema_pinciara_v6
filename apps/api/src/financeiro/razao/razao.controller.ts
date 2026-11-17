import { Controller, Get, Header, Inject, Query } from "@nestjs/common";
import { type FiltroRazaoInput, FiltroRazaoSchema } from "@pinciara/shared";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { RazaoService } from "./razao.service.js";

@Modulo("financeiro")
@Controller("financeiro")
export class RazaoController {
  constructor(@Inject(RazaoService) private readonly razao: RazaoService) {}

  @Get("razao")
  @Permite("financeiro", "ler")
  @Header("Cache-Control", "no-store")
  async listar(@Query(new ZodValidationPipe(FiltroRazaoSchema)) filtros: FiltroRazaoInput) {
    return this.razao.listar(filtros);
  }

  @Get("razao/verificacao")
  @Permite("financeiro", "gerenciar")
  @Header("Cache-Control", "no-store")
  async verificar() {
    return this.razao.verificarCadeia();
  }
}
