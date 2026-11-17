import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  ParseIntPipe,
  Patch,
  Req,
} from "@nestjs/common";
import { type AtualizarGarantiaInput, AtualizarGarantiaSchema } from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../shared-kernel/zod-validacao.pipe.js";
import type { GarantiaDto } from "./garantias.repository.js";
import { GarantiasService } from "./garantias.service.js";

function atorDe(req: RequisicaoAutenticada) {
  return { usuarioId: req.usuario?.id ?? null, ip: req.ip ?? null };
}

@Modulo("contratos")
@Controller("garantias")
export class GarantiasController {
  constructor(@Inject(GarantiasService) private readonly garantias: GarantiasService) {}

  @Get("pendencias")
  @Permite("contratos", "ler")
  @Header("Cache-Control", "no-store")
  async pendencias() {
    return this.garantias.listarPendencias();
  }

  @Patch(":id")
  @Permite("contratos", "escrever")
  @Header("Cache-Control", "no-store")
  async atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarGarantiaSchema)) corpo: AtualizarGarantiaInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<GarantiaDto> {
    return this.garantias.atualizar(id, corpo, atorDe(req));
  }
}
