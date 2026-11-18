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
  type CancelarDespesaInput,
  CancelarDespesaSchema,
  type CriarDespesaInput,
  CriarDespesaSchema,
  type CriarDespesasRecorrentesInput,
  CriarDespesasRecorrentesSchema,
  type FiltroDespesasInput,
  FiltroDespesasSchema,
  type PagarDespesaInput,
  PagarDespesaSchema,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { DespesasService } from "./despesas.service.js";

function atorDe(req: RequisicaoAutenticada) {
  return { usuarioId: req.usuario?.id ?? null, ip: req.ip ?? null };
}

@Modulo("financeiro")
@Controller("financeiro")
export class DespesasController {
  constructor(@Inject(DespesasService) private readonly despesas: DespesasService) {}

  @Get("despesas")
  @Permite("financeiro", "ler")
  @Header("Cache-Control", "no-store")
  async listar(@Query(new ZodValidationPipe(FiltroDespesasSchema)) filtros: FiltroDespesasInput) {
    return this.despesas.listar(filtros);
  }

  @Post("despesas")
  @Permite("financeiro", "escrever")
  @Header("Cache-Control", "no-store")
  async criar(
    @Body(new ZodValidationPipe(CriarDespesaSchema)) corpo: CriarDespesaInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.despesas.criar(corpo, atorDe(req));
  }

  @Post("despesas/recorrentes")
  @Permite("financeiro", "escrever")
  @Header("Cache-Control", "no-store")
  async gerarRecorrentes(
    @Body(new ZodValidationPipe(CriarDespesasRecorrentesSchema))
    corpo: CriarDespesasRecorrentesInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.despesas.gerarRecorrentes(corpo, atorDe(req));
  }

  @Post("despesas/:id/pagar")
  @HttpCode(200)
  @Permite("financeiro", "escrever")
  @Header("Cache-Control", "no-store")
  async pagar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(PagarDespesaSchema)) corpo: PagarDespesaInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.despesas.pagar(id, corpo, atorDe(req));
  }

  @Post("despesas/:id/cancelar")
  @HttpCode(200)
  @Permite("financeiro", "escrever")
  @Header("Cache-Control", "no-store")
  async cancelar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(CancelarDespesaSchema)) corpo: CancelarDespesaInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.despesas.cancelar(id, corpo.motivo, atorDe(req));
  }
}
