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
  type AprovarOrcamentoManutencaoInput,
  AprovarOrcamentoManutencaoSchema,
  type AtualizarManutencaoInput,
  AtualizarManutencaoSchema,
  type ConcluirManutencaoInput,
  ConcluirManutencaoSchema,
  type CriarManutencaoInput,
  CriarManutencaoSchema,
  type CriarOrcamentoManutencaoInput,
  CriarOrcamentoManutencaoSchema,
  type FiltroManutencoesInput,
  FiltroManutencoesSchema,
} from "@pinciara/shared";
import { atorComercialDe } from "../../comercial/lead.policy.js";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { ManutencoesService } from "./manutencoes.service.js";

@Modulo("operacoes")
@Controller("manutencoes")
export class ManutencoesController {
  constructor(@Inject(ManutencoesService) private readonly manutencoes: ManutencoesService) {}

  @Get()
  @Permite("operacoes", "ler")
  @Header("Cache-Control", "no-store")
  async listar(
    @Query(new ZodValidationPipe(FiltroManutencoesSchema)) filtro: FiltroManutencoesInput,
  ) {
    return this.manutencoes.listar(filtro);
  }

  @Post()
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async criar(
    @Body(new ZodValidationPipe(CriarManutencaoSchema)) corpo: CriarManutencaoInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.manutencoes.criar(corpo, atorComercialDe(req));
  }

  @Get(":id")
  @Permite("operacoes", "ler")
  @Header("Cache-Control", "no-store")
  async buscarPorId(@Param("id", ParseIntPipe) id: number) {
    return this.manutencoes.buscarPorId(id);
  }

  @Patch(":id")
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarManutencaoSchema)) corpo: AtualizarManutencaoInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.manutencoes.atualizar(id, corpo, atorComercialDe(req));
  }

  @Delete(":id")
  @HttpCode(204)
  @Permite("operacoes", "gerenciar")
  @Header("Cache-Control", "no-store")
  async remover(@Param("id", ParseIntPipe) id: number, @Req() req: RequisicaoAutenticada) {
    await this.manutencoes.remover(id, atorComercialDe(req));
  }

  @Post(":id/orcamentos")
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async adicionarOrcamento(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(CriarOrcamentoManutencaoSchema))
    corpo: CriarOrcamentoManutencaoInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.manutencoes.adicionarOrcamento(id, corpo, atorComercialDe(req));
  }

  @Post(":id/aprovacao")
  @HttpCode(200)
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async aprovar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AprovarOrcamentoManutencaoSchema))
    corpo: AprovarOrcamentoManutencaoInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.manutencoes.aprovarPeloProprietario(id, corpo, atorComercialDe(req));
  }

  @Post(":id/iniciar")
  @HttpCode(200)
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async iniciar(@Param("id", ParseIntPipe) id: number, @Req() req: RequisicaoAutenticada) {
    return this.manutencoes.iniciar(id, atorComercialDe(req));
  }

  @Post(":id/concluir")
  @HttpCode(200)
  @Permite("operacoes", "escrever")
  @Header("Cache-Control", "no-store")
  async concluir(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(ConcluirManutencaoSchema)) corpo: ConcluirManutencaoInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.manutencoes.concluir(id, corpo, atorComercialDe(req));
  }
}
