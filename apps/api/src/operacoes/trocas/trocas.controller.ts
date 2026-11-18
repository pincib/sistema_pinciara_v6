import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import {
  type AlterarStatusTrocaTitularidadeInput,
  AlterarStatusTrocaTitularidadeSchema,
  type CriarTrocaTitularidadeInput,
  CriarTrocaTitularidadeSchema,
  type FiltroTrocasTitularidadeInput,
  FiltroTrocasTitularidadeSchema,
} from "@pinciara/shared";
import { atorComercialDe } from "../../comercial/lead.policy.js";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { TrocasService } from "./trocas.service.js";

@Modulo("operacoes")
@Controller("trocas-titularidade")
export class TrocasController {
  constructor(@Inject(TrocasService) private readonly trocas: TrocasService) {}

  @Get()
  @Permite("operacoes", "ler")
  @Header("Cache-Control", "no-store")
  async listar(
    @Query(new ZodValidationPipe(FiltroTrocasTitularidadeSchema))
    filtro: FiltroTrocasTitularidadeInput,
  ) {
    return this.trocas.listar(filtro);
  }

  @Post()
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async criar(
    @Body(new ZodValidationPipe(CriarTrocaTitularidadeSchema)) corpo: CriarTrocaTitularidadeInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.trocas.criar(corpo, atorComercialDe(req));
  }

  @Patch(":id/status")
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async alterarStatus(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AlterarStatusTrocaTitularidadeSchema))
    corpo: AlterarStatusTrocaTitularidadeInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.trocas.alterarStatus(id, corpo, atorComercialDe(req));
  }
}
