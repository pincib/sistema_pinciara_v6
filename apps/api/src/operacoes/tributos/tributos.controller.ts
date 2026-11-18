import { Body, Controller, Get, Header, Inject, Post, Query, Req, Res } from "@nestjs/common";
import {
  type CriarIptuParceladoInput,
  CriarIptuParceladoSchema,
  type CriarTributoInput,
  CriarTributoSchema,
  type FiltroTributosInput,
  FiltroTributosSchema,
  type RelatorioTributosQueryInput,
  RelatorioTributosQuerySchema,
} from "@pinciara/shared";
import type { Response } from "express";
import { atorComercialDe } from "../../comercial/lead.policy.js";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { TributosService } from "./tributos.service.js";

@Modulo("operacoes")
@Controller("tributos")
export class TributosController {
  constructor(@Inject(TributosService) private readonly tributos: TributosService) {}

  @Get()
  @Permite("operacoes", "ler")
  @Header("Cache-Control", "no-store")
  async listar(@Query(new ZodValidationPipe(FiltroTributosSchema)) filtro: FiltroTributosInput) {
    return this.tributos.listar(filtro);
  }

  @Post()
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async criar(
    @Body(new ZodValidationPipe(CriarTributoSchema)) corpo: CriarTributoInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.tributos.criar(corpo, atorComercialDe(req));
  }

  @Post("iptu-parcelado")
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async criarIptuParcelado(
    @Body(new ZodValidationPipe(CriarIptuParceladoSchema)) corpo: CriarIptuParceladoInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.tributos.criarIptuParcelado(corpo, atorComercialDe(req));
  }

  @Get("relatorio.csv")
  @Permite("operacoes", "ler")
  async relatorioCsv(
    @Query(new ZodValidationPipe(RelatorioTributosQuerySchema)) query: RelatorioTributosQueryInput,
    @Res() res: Response,
  ): Promise<void> {
    const buffer = await this.tributos.gerarRelatorioCsv(query);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="tributos.csv"');
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.status(200).send(buffer);
  }
}
