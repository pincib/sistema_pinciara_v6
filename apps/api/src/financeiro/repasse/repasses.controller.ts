import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import {
  type FiltroRepassesInput,
  FiltroRepassesSchema,
  type TransferirRepasseInput,
  TransferirRepasseSchema,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { type RepasseDto, RepassesService } from "./repasses.service.js";

@Modulo("financeiro")
@Controller("financeiro")
export class RepassesController {
  constructor(@Inject(RepassesService) private readonly repasses: RepassesService) {}

  @Get("repasses")
  @Permite("financeiro", "ler")
  @Header("Cache-Control", "no-store")
  async listar(@Query(new ZodValidationPipe(FiltroRepassesSchema)) filtros: FiltroRepassesInput) {
    return this.repasses.listar(filtros);
  }

  @Post("repasses/:id/autorizar")
  @HttpCode(200)
  @Permite("financeiro", "gerenciar")
  @Header("Cache-Control", "no-store")
  async autorizar(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: RequisicaoAutenticada,
  ): Promise<RepasseDto> {
    return this.repasses.autorizar(id, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
  }

  @Post("repasses/:id/transferir")
  @HttpCode(200)
  @Permite("financeiro", "gerenciar")
  @Header("Cache-Control", "no-store")
  async transferir(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(TransferirRepasseSchema)) corpo: TransferirRepasseInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<RepasseDto> {
    return this.repasses.transferir(id, corpo, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
  }
}
