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
  type AtualizarImovelInput,
  AtualizarImovelSchema,
  type ConcluirCadastroInput,
  ConcluirCadastroSchema,
  type CriarImovelInput,
  CriarImovelSchema,
  type DefinirProprietariosImovelInput,
  DefinirProprietariosImovelSchema,
  type FiltroImoveisInput,
  FiltroImoveisSchema,
} from "@pinciara/shared";
import { z } from "zod";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import type { ImovelDto } from "./imoveis.repository.js";
import { ImoveisService } from "./imoveis.service.js";

const FichaQuerySchema = z.object({
  incluirZeros: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .default(false),
});

function atorDe(req: RequisicaoAutenticada) {
  return { usuarioId: req.usuario?.id ?? null, ip: req.ip ?? null };
}

@Modulo("cadastros")
@Controller("imoveis")
export class ImoveisController {
  constructor(@Inject(ImoveisService) private readonly imoveis: ImoveisService) {}

  @Get()
  @Permite("cadastros", "ler")
  async listar(@Query(new ZodValidationPipe(FiltroImoveisSchema)) filtro: FiltroImoveisInput) {
    return this.imoveis.listar(filtro);
  }

  @Post()
  @Permite("cadastros", "escrever")
  async criar(
    @Body(new ZodValidationPipe(CriarImovelSchema)) corpo: CriarImovelInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<ImovelDto> {
    return this.imoveis.criar(corpo, atorDe(req));
  }

  @Get(":id")
  @Permite("cadastros", "ler")
  async buscarPorId(
    @Param("id", ParseIntPipe) id: number,
    @Query(new ZodValidationPipe(FichaQuerySchema)) query: { incluirZeros: boolean },
  ): Promise<ImovelDto> {
    return this.imoveis.buscarPorId(id, { incluirZeros: query.incluirZeros });
  }

  @Patch(":id")
  @Permite("cadastros", "escrever")
  async atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarImovelSchema)) corpo: AtualizarImovelInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<ImovelDto> {
    return this.imoveis.atualizar(id, corpo, atorDe(req));
  }

  @Put(":id/proprietarios")
  @Permite("cadastros", "escrever")
  async definirProprietarios(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(DefinirProprietariosImovelSchema))
    corpo: DefinirProprietariosImovelInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<ImovelDto> {
    return this.imoveis.definirProprietarios(id, corpo.proprietarios, atorDe(req));
  }

  @Delete(":id")
  @HttpCode(204)
  @Permite("cadastros", "gerenciar")
  async apagar(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: RequisicaoAutenticada,
  ): Promise<void> {
    await this.imoveis.apagarParaLixeira(id, atorDe(req));
  }

  @Get(":id/historico-codigo")
  @Permite("cadastros", "ler")
  async historicoCodigo(@Param("id", ParseIntPipe) id: number) {
    const dados = await this.imoveis.listarHistoricoCodigo(id);
    return { dados, total: dados.length };
  }

  @Get(":id/placas")
  @Permite("cadastros", "ler")
  async placasDoImovel(@Param("id", ParseIntPipe) id: number) {
    const dados = await this.imoveis.listarPlacas(id);
    return { dados, total: dados.length };
  }

  @Post(":id/concluir")
  @HttpCode(200)
  @Permite("cadastros", "escrever")
  async concluir(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(ConcluirCadastroSchema)) corpo: ConcluirCadastroInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<ImovelDto> {
    return this.imoveis.concluir(id, corpo, atorDe(req));
  }
}
