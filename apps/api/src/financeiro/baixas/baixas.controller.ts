import {
  Body,
  Controller,
  Header,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Post,
  Req,
} from "@nestjs/common";
import {
  type BaixarCobrancaInput,
  BaixarCobrancaSchema,
  type EstornarBaixaInput,
  EstornarBaixaSchema,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { type BaixaDto, BaixasService } from "./baixas.service.js";

@Modulo("financeiro")
@Controller("financeiro")
export class BaixasController {
  constructor(@Inject(BaixasService) private readonly baixas: BaixasService) {}

  @Post("cobrancas/:id/baixas")
  @Permite("financeiro", "escrever")
  @Header("Cache-Control", "no-store")
  async registrarBaixa(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(BaixarCobrancaSchema)) corpo: BaixarCobrancaInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<BaixaDto> {
    return this.baixas.registrarBaixa(id, corpo, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
  }

  @Post("baixas/:id/estorno")
  @HttpCode(200)
  @Permite("financeiro", "gerenciar")
  @Header("Cache-Control", "no-store")
  async estornarBaixa(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(EstornarBaixaSchema)) corpo: EstornarBaixaInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<BaixaDto> {
    return this.baixas.estornarBaixa(id, corpo.motivo, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
  }
}
