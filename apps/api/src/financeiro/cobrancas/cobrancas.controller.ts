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
  type AdicionarRubricaInput,
  AdicionarRubricaSchema,
  CompetenciaParamSchema,
  type FiltroCobrancasInput,
  FiltroCobrancasSchema,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import type { CobrancaDto } from "./cobrancas.repository.js";
import { CobrancasService } from "./cobrancas.service.js";

function atorDe(req: RequisicaoAutenticada) {
  return { usuarioId: req.usuario?.id ?? null, ip: req.ip ?? null };
}

@Modulo("financeiro")
@Controller("financeiro")
export class CobrancasController {
  constructor(@Inject(CobrancasService) private readonly cobrancas: CobrancasService) {}

  @Post("competencias/:comp/gerar-cobrancas")
  @HttpCode(200)
  @Permite("financeiro", "gerenciar")
  @Header("Cache-Control", "no-store")
  async gerarPorCompetencia(
    @Param("comp", new ZodValidationPipe(CompetenciaParamSchema)) comp: string,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.cobrancas.gerarPorCompetencia(comp, atorDe(req));
  }

  @Get("cobrancas")
  @Permite("financeiro", "ler")
  @Header("Cache-Control", "no-store")
  async listar(@Query(new ZodValidationPipe(FiltroCobrancasSchema)) filtro: FiltroCobrancasInput) {
    return this.cobrancas.listar(filtro);
  }

  @Get("cobrancas/:id")
  @Permite("financeiro", "ler")
  @Header("Cache-Control", "no-store")
  async buscarPorId(@Param("id", ParseIntPipe) id: number): Promise<CobrancaDto> {
    return this.cobrancas.buscarPorId(id);
  }

  @Post("cobrancas/:id/rubricas")
  @Permite("financeiro", "escrever")
  @Header("Cache-Control", "no-store")
  async adicionarRubrica(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AdicionarRubricaSchema)) corpo: AdicionarRubricaInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<CobrancaDto> {
    return this.cobrancas.adicionarRubrica(id, corpo, atorDe(req));
  }
}
