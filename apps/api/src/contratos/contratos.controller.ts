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
  Put,
  Query,
  Req,
} from "@nestjs/common";
import {
  type AtualizarContratoInput,
  AtualizarContratoSchema,
  type CriarContratoInput,
  CriarContratoSchema,
  type CriarGarantiaInput,
  CriarGarantiaSchema,
  type DefinirInquilinosContratoInput,
  DefinirInquilinosContratoSchema,
  type FiltroContratosInput,
  FiltroContratosSchema,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../shared-kernel/zod-validacao.pipe.js";
import type { ContratoDto } from "./contratos.repository.js";
import { ContratosService } from "./contratos.service.js";
import type { GarantiaDto } from "./garantias.repository.js";
import { GarantiasService } from "./garantias.service.js";

function atorDe(req: RequisicaoAutenticada) {
  return { usuarioId: req.usuario?.id ?? null, ip: req.ip ?? null };
}

@Modulo("contratos")
@Controller("contratos")
export class ContratosController {
  constructor(
    @Inject(ContratosService) private readonly contratos: ContratosService,
    @Inject(GarantiasService) private readonly garantias: GarantiasService,
  ) {}

  @Get()
  @Permite("contratos", "ler")
  @Header("Cache-Control", "no-store")
  async listar(@Query(new ZodValidationPipe(FiltroContratosSchema)) filtro: FiltroContratosInput) {
    return this.contratos.listar(filtro);
  }

  @Post()
  @Permite("contratos", "escrever")
  @Header("Cache-Control", "no-store")
  async criar(
    @Body(new ZodValidationPipe(CriarContratoSchema)) corpo: CriarContratoInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<ContratoDto> {
    return this.contratos.criar(corpo, atorDe(req));
  }

  @Get(":id")
  @Permite("contratos", "ler")
  @Header("Cache-Control", "no-store")
  async buscarPorId(@Param("id", ParseIntPipe) id: number): Promise<ContratoDto> {
    return this.contratos.buscarPorId(id);
  }

  @Patch(":id")
  @Permite("contratos", "escrever")
  @Header("Cache-Control", "no-store")
  async atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarContratoSchema)) corpo: AtualizarContratoInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<ContratoDto> {
    return this.contratos.atualizar(id, corpo, atorDe(req));
  }

  @Put(":id/inquilinos")
  @Permite("contratos", "escrever")
  @Header("Cache-Control", "no-store")
  async definirInquilinos(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(DefinirInquilinosContratoSchema))
    corpo: DefinirInquilinosContratoInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<ContratoDto> {
    return this.contratos.definirInquilinos(id, corpo.inquilinos, atorDe(req));
  }

  @Post(":id/ativar")
  @HttpCode(200)
  @Permite("contratos", "escrever")
  @Header("Cache-Control", "no-store")
  async ativar(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: RequisicaoAutenticada,
  ): Promise<ContratoDto> {
    return this.contratos.ativar(id, atorDe(req));
  }

  @Delete(":id")
  @HttpCode(204)
  @Permite("contratos", "gerenciar")
  async apagar(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: RequisicaoAutenticada,
  ): Promise<void> {
    await this.contratos.apagarParaLixeira(id, atorDe(req));
  }

  @Post(":id/garantias")
  @Permite("contratos", "escrever")
  @Header("Cache-Control", "no-store")
  async adicionarGarantia(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(CriarGarantiaSchema)) corpo: CriarGarantiaInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<GarantiaDto> {
    return this.garantias.criar(id, corpo, atorDe(req));
  }
}
