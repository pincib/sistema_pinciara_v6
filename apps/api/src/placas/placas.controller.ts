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
  Put,
  Query,
  Req,
} from "@nestjs/common";
import {
  type AtualizarPlacaInput,
  AtualizarPlacaSchema,
  type ChaveMinimoPlacaInput,
  ChaveMinimoPlacaSchema,
  type CriarPlacaInput,
  CriarPlacaSchema,
  type FiltroPlacasInput,
  FiltroPlacasSchema,
  type MoverPlacaInput,
  MoverPlacaSchema,
  type SalvarMinimosPlacasInput,
  SalvarMinimosPlacasSchema,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../shared-kernel/zod-validacao.pipe.js";
import type { PlacaDto } from "./placas.repository.js";
import { PlacasService } from "./placas.service.js";

function atorDe(req: RequisicaoAutenticada) {
  return { usuarioId: req.usuario?.id ?? null, ip: req.ip ?? null };
}

@Modulo("placas")
@Controller("placas")
export class PlacasController {
  constructor(@Inject(PlacasService) private readonly placas: PlacasService) {}

  @Get()
  @Permite("placas", "ler")
  async listar(@Query(new ZodValidationPipe(FiltroPlacasSchema)) filtro: FiltroPlacasInput) {
    return this.placas.listar(filtro);
  }

  @Post()
  @Permite("placas", "escrever")
  async criar(
    @Body(new ZodValidationPipe(CriarPlacaSchema)) corpo: CriarPlacaInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<PlacaDto> {
    return this.placas.criar(corpo, atorDe(req));
  }

  @Get("minimos")
  @Permite("placas", "ler")
  async listarMinimos() {
    const dados = await this.placas.listarMinimos();
    return { dados, total: dados.length };
  }

  @Put("minimos")
  @Permite("placas", "gerenciar")
  async salvarMinimos(
    @Body(new ZodValidationPipe(SalvarMinimosPlacasSchema)) corpo: SalvarMinimosPlacasInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    const dados = await this.placas.salvarMinimos(corpo.itens, atorDe(req));
    return { dados, total: dados.length };
  }

  @Delete("minimos")
  @HttpCode(204)
  @Permite("placas", "gerenciar")
  async apagarMinimo(
    @Body(new ZodValidationPipe(ChaveMinimoPlacaSchema)) corpo: ChaveMinimoPlacaInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<void> {
    await this.placas.apagarMinimo(corpo, atorDe(req));
  }

  @Post("minimos/criar-faltantes")
  @HttpCode(200)
  @Permite("placas", "escrever")
  async criarFaltantes(@Req() req: RequisicaoAutenticada) {
    const criadas = await this.placas.criarFaltantes(atorDe(req));
    return { criadas, total: criadas.length };
  }

  @Get(":id")
  @Permite("placas", "ler")
  async buscarPorId(@Param("id", ParseIntPipe) id: number): Promise<PlacaDto> {
    return this.placas.buscarPorId(id);
  }

  @Patch(":id")
  @Permite("placas", "escrever")
  async atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarPlacaSchema)) corpo: AtualizarPlacaInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<PlacaDto> {
    return this.placas.atualizar(id, corpo, atorDe(req));
  }

  @Delete(":id")
  @HttpCode(204)
  @Permite("placas", "gerenciar")
  async apagar(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: RequisicaoAutenticada,
  ): Promise<void> {
    await this.placas.apagarParaLixeira(id, atorDe(req));
  }

  @Post(":id/mover")
  @HttpCode(200)
  @Permite("placas", "escrever")
  async mover(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(MoverPlacaSchema)) corpo: MoverPlacaInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<PlacaDto> {
    return this.placas.mover(id, corpo, atorDe(req));
  }

  @Get(":id/movimentos")
  @Permite("placas", "ler")
  async listarMovimentos(@Param("id", ParseIntPipe) id: number) {
    const dados = await this.placas.listarMovimentos(id);
    return { dados, total: dados.length };
  }
}
