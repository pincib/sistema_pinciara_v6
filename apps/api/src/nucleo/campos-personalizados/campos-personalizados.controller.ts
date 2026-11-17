import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import {
  type AtualizarCampoPersonalizadoInput,
  AtualizarCampoPersonalizadoSchema,
  type CriarCampoPersonalizadoInput,
  CriarCampoPersonalizadoSchema,
  type FiltroCamposPersonalizadosInput,
  FiltroCamposPersonalizadosSchema,
} from "@pinciara/shared";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import type { RequisicaoAutenticada } from "../auth/sessao.guard.js";
import { Modulo, Permite } from "../modulos.registry.js";
import type { CampoPersonalizadoDto } from "./campos-personalizados.repository.js";
import { CamposPersonalizadosService } from "./campos-personalizados.service.js";

@Modulo("nucleo")
@Controller("campos-personalizados")
export class CamposPersonalizadosController {
  constructor(
    @Inject(CamposPersonalizadosService)
    private readonly campos: CamposPersonalizadosService,
  ) {}

  @Get()
  @Permite("nucleo", "ler")
  async listar(
    @Query(new ZodValidationPipe(FiltroCamposPersonalizadosSchema))
    filtros: FiltroCamposPersonalizadosInput,
  ): Promise<{ dados: CampoPersonalizadoDto[]; total: number }> {
    const dados = await this.campos.listar(filtros);
    return { dados, total: dados.length };
  }

  @Post()
  @Permite("nucleo", "gerenciar")
  async criar(
    @Body(new ZodValidationPipe(CriarCampoPersonalizadoSchema)) corpo: CriarCampoPersonalizadoInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<CampoPersonalizadoDto> {
    return this.campos.criar(corpo, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
  }

  @Patch(":id")
  @Permite("nucleo", "gerenciar")
  async atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarCampoPersonalizadoSchema))
    corpo: AtualizarCampoPersonalizadoInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<CampoPersonalizadoDto> {
    return this.campos.atualizar(id, corpo, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
  }
}
