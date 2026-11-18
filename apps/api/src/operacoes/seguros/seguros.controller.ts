import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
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
  type AtualizarSeguroInput,
  AtualizarSeguroSchema,
  type CancelarSeguroInput,
  CancelarSeguroSchema,
  type CriarSeguroInput,
  CriarSeguroSchema,
  type CriarSinistroSeguroInput,
  CriarSinistroSeguroSchema,
  type FiltroSegurosInput,
  FiltroSegurosSchema,
  type RenovarSeguroInput,
  RenovarSeguroSchema,
  type SegurosAVencerQueryInput,
  SegurosAVencerQuerySchema,
} from "@pinciara/shared";
import { atorComercialDe } from "../../comercial/lead.policy.js";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { SegurosService } from "./seguros.service.js";

@Modulo("operacoes")
@Controller("seguros")
export class SegurosController {
  constructor(@Inject(SegurosService) private readonly seguros: SegurosService) {}

  @Get()
  @Permite("operacoes", "ler")
  @Header("Cache-Control", "no-store")
  async listar(@Query(new ZodValidationPipe(FiltroSegurosSchema)) filtro: FiltroSegurosInput) {
    return this.seguros.listar(filtro);
  }

  @Get("a-vencer")
  @Permite("operacoes", "ler")
  @Header("Cache-Control", "no-store")
  async listarAVencer(
    @Query(new ZodValidationPipe(SegurosAVencerQuerySchema)) query: SegurosAVencerQueryInput,
  ) {
    return this.seguros.listarAVencer(query.dias);
  }

  @Post()
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async criar(
    @Body(new ZodValidationPipe(CriarSeguroSchema)) corpo: CriarSeguroInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.seguros.criar(corpo, atorComercialDe(req));
  }

  @Get(":id")
  @Permite("operacoes", "ler")
  @Header("Cache-Control", "no-store")
  async buscarPorId(@Param("id", ParseIntPipe) id: number) {
    return this.seguros.buscarPorId(id);
  }

  @Patch(":id")
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarSeguroSchema)) corpo: AtualizarSeguroInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.seguros.atualizar(id, corpo, atorComercialDe(req));
  }

  @Delete(":id")
  @HttpCode(204)
  @Permite("operacoes", "gerenciar")
  @Header("Cache-Control", "no-store")
  async remover(@Param("id", ParseIntPipe) id: number, @Req() req: RequisicaoAutenticada) {
    await this.seguros.remover(id, atorComercialDe(req));
  }

  @Post(":id/sinistros")
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async registrarSinistro(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(CriarSinistroSeguroSchema)) corpo: CriarSinistroSeguroInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.seguros.registrarSinistro(id, corpo, atorComercialDe(req));
  }

  @Post(":id/renovar")
  @HttpCode(200)
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async renovar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(RenovarSeguroSchema)) corpo: RenovarSeguroInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.seguros.renovar(id, corpo, atorComercialDe(req));
  }

  @Post(":id/cancelar")
  @HttpCode(200)
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async cancelar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(CancelarSeguroSchema)) corpo: CancelarSeguroInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.seguros.cancelar(id, corpo, atorComercialDe(req));
  }
}
