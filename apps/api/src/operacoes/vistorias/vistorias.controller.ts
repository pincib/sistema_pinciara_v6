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
  type AdicionarItensVistoriaInput,
  AdicionarItensVistoriaSchema,
  type AtualizarVistoriaInput,
  AtualizarVistoriaSchema,
  type CompararVistoriasQueryInput,
  CompararVistoriasQuerySchema,
  type ContestarVistoriaInput,
  ContestarVistoriaSchema,
  type CriarVistoriaInput,
  CriarVistoriaSchema,
  type FiltroVistoriasInput,
  FiltroVistoriasSchema,
} from "@pinciara/shared";
import { atorComercialDe } from "../../comercial/lead.policy.js";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { VistoriasService } from "./vistorias.service.js";

@Modulo("operacoes")
@Controller("vistorias")
export class VistoriasController {
  constructor(@Inject(VistoriasService) private readonly vistorias: VistoriasService) {}

  @Get()
  @Permite("operacoes", "ler")
  @Header("Cache-Control", "no-store")
  async listar(@Query(new ZodValidationPipe(FiltroVistoriasSchema)) filtro: FiltroVistoriasInput) {
    return this.vistorias.listar(filtro);
  }

  @Get("comparar")
  @Permite("operacoes", "ler")
  @Header("Cache-Control", "no-store")
  async comparar(
    @Query(new ZodValidationPipe(CompararVistoriasQuerySchema)) query: CompararVistoriasQueryInput,
  ) {
    return this.vistorias.comparar(query.entrada, query.saida);
  }

  @Post()
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async criar(
    @Body(new ZodValidationPipe(CriarVistoriaSchema)) corpo: CriarVistoriaInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.vistorias.criar(corpo, atorComercialDe(req));
  }

  @Get(":id")
  @Permite("operacoes", "ler")
  @Header("Cache-Control", "no-store")
  async buscarPorId(@Param("id", ParseIntPipe) id: number) {
    return this.vistorias.buscarPorId(id);
  }

  @Patch(":id")
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarVistoriaSchema)) corpo: AtualizarVistoriaInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.vistorias.atualizar(id, corpo, atorComercialDe(req));
  }

  @Delete(":id")
  @HttpCode(204)
  @Permite("operacoes", "gerenciar")
  @Header("Cache-Control", "no-store")
  async remover(@Param("id", ParseIntPipe) id: number, @Req() req: RequisicaoAutenticada) {
    await this.vistorias.remover(id, atorComercialDe(req));
  }

  @Post(":id/itens")
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async adicionarItens(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AdicionarItensVistoriaSchema)) corpo: AdicionarItensVistoriaInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.vistorias.adicionarItens(id, corpo, atorComercialDe(req));
  }

  @Post(":id/emitir")
  @HttpCode(200)
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async emitir(@Param("id", ParseIntPipe) id: number, @Req() req: RequisicaoAutenticada) {
    return this.vistorias.emitir(id, atorComercialDe(req));
  }

  @Post(":id/contestacoes")
  @HttpCode(200)
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async contestar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(ContestarVistoriaSchema)) corpo: ContestarVistoriaInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.vistorias.contestar(id, corpo, atorComercialDe(req));
  }
}
