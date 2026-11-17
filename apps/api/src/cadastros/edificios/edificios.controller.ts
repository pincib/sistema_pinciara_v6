import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import {
  type AtualizarEdificioInput,
  AtualizarEdificioSchema,
  type CriarEdificioInput,
  CriarEdificioSchema,
  type FiltroEdificiosInput,
  FiltroEdificiosSchema,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import type { EdificioDto } from "./edificios.repository.js";
import { EdificiosService } from "./edificios.service.js";

function atorDe(req: RequisicaoAutenticada) {
  return { usuarioId: req.usuario?.id ?? null, ip: req.ip ?? null };
}

@Modulo("cadastros")
@Controller("edificios")
export class EdificiosController {
  constructor(@Inject(EdificiosService) private readonly edificios: EdificiosService) {}

  @Get()
  @Permite("cadastros", "ler")
  async listar(@Query(new ZodValidationPipe(FiltroEdificiosSchema)) filtro: FiltroEdificiosInput) {
    return this.edificios.listar(filtro);
  }

  @Post()
  @Permite("cadastros", "escrever")
  async criar(
    @Body(new ZodValidationPipe(CriarEdificioSchema)) corpo: CriarEdificioInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<EdificioDto> {
    return this.edificios.criar(corpo, atorDe(req));
  }

  @Get(":id")
  @Permite("cadastros", "ler")
  async buscarPorId(@Param("id", ParseIntPipe) id: number): Promise<EdificioDto> {
    return this.edificios.buscarPorId(id);
  }

  @Patch(":id")
  @Permite("cadastros", "escrever")
  async atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarEdificioSchema)) corpo: AtualizarEdificioInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<EdificioDto> {
    return this.edificios.atualizar(id, corpo, atorDe(req));
  }

  @Delete(":id")
  @HttpCode(204)
  @Permite("cadastros", "gerenciar")
  async apagar(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: RequisicaoAutenticada,
  ): Promise<void> {
    await this.edificios.apagarParaLixeira(id, atorDe(req));
  }
}
