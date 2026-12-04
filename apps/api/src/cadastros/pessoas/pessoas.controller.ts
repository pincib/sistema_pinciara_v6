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
  type AdicionarPapelPessoaInput,
  AdicionarPapelPessoaSchema,
  type AtualizarPessoaInput,
  AtualizarPessoaSchema,
  type ConcluirCadastroInput,
  ConcluirCadastroSchema,
  type CriarAvaliacaoPrestadorInput,
  CriarAvaliacaoPrestadorSchema,
  type CriarPessoaInput,
  CriarPessoaSchema,
  type FiltroPessoasInput,
  FiltroPessoasSchema,
  PAPEIS_PESSOA,
  type PapelPessoa,
} from "@pinciara/shared";
import { z } from "zod";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite, RestritoAGestor } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import type { AvaliacaoPrestadorDto, PessoaDto } from "./pessoas.repository.js";
import { type AtorPessoa, PessoasService } from "./pessoas.service.js";

const PapelParamSchema = z.enum(PAPEIS_PESSOA, { error: "Papel inválido" });

function atorDe(req: RequisicaoAutenticada): AtorPessoa {
  return {
    usuarioId: req.usuario?.id ?? null,
    ip: req.ip ?? null,
    perfil: req.usuario?.perfil,
  };
}

@Modulo("cadastros")
@Controller("pessoas")
export class PessoasController {
  constructor(@Inject(PessoasService) private readonly pessoas: PessoasService) {}

  @Get()
  @Permite("cadastros", "ler")
  @Header("Cache-Control", "no-store")
  async listar(@Query(new ZodValidationPipe(FiltroPessoasSchema)) filtro: FiltroPessoasInput) {
    return this.pessoas.listar(filtro);
  }

  @Post()
  @Permite("cadastros", "escrever")
  @Header("Cache-Control", "no-store")
  async criar(
    @Body(new ZodValidationPipe(CriarPessoaSchema)) corpo: CriarPessoaInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<PessoaDto> {
    return this.pessoas.criar(corpo, atorDe(req));
  }

  @Get(":id")
  @Permite("cadastros", "ler")
  @Header("Cache-Control", "no-store")
  async buscarPorId(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: RequisicaoAutenticada,
  ): Promise<PessoaDto> {
    return this.pessoas.buscarPorId(id, req.usuario?.perfil);
  }

  @Patch(":id")
  @Permite("cadastros", "escrever")
  @Header("Cache-Control", "no-store")
  async atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarPessoaSchema)) corpo: AtualizarPessoaInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<PessoaDto> {
    return this.pessoas.atualizar(id, corpo, atorDe(req));
  }

  @Delete(":id")
  @HttpCode(204)
  @Permite("cadastros", "gerenciar")
  async apagar(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: RequisicaoAutenticada,
  ): Promise<void> {
    await this.pessoas.apagarParaLixeira(id, atorDe(req));
  }

  @Post(":id/papeis")
  @HttpCode(200)
  @Permite("cadastros", "escrever")
  async adicionarPapel(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AdicionarPapelPessoaSchema)) corpo: AdicionarPapelPessoaInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<PessoaDto> {
    return this.pessoas.adicionarPapel(id, corpo, atorDe(req));
  }

  @Delete(":id/papeis/:papel")
  @Permite("cadastros", "escrever")
  async removerPapel(
    @Param("id", ParseIntPipe) id: number,
    @Param("papel", new ZodValidationPipe(PapelParamSchema)) papel: PapelPessoa,
    @Req() req: RequisicaoAutenticada,
  ): Promise<PessoaDto> {
    return this.pessoas.removerPapel(id, papel, atorDe(req));
  }

  @Post(":id/avaliacoes")
  @Permite("cadastros", "escrever")
  async avaliar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(CriarAvaliacaoPrestadorSchema)) corpo: CriarAvaliacaoPrestadorInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<AvaliacaoPrestadorDto> {
    return this.pessoas.avaliarPrestador(id, corpo, atorDe(req));
  }

  @Get(":id/linha-do-tempo")
  @Permite("cadastros", "ler")
  async linhaDoTempo(@Param("id", ParseIntPipe) id: number) {
    const dados = await this.pessoas.listarLinhaDoTempo(id);
    return { dados, total: dados.length };
  }

  @Post(":id/concluir")
  @HttpCode(200)
  @Permite("cadastros", "escrever")
  @Header("Cache-Control", "no-store")
  async concluir(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(ConcluirCadastroSchema)) corpo: ConcluirCadastroInput,
    @Req() req: RequisicaoAutenticada,
  ): Promise<PessoaDto> {
    return this.pessoas.concluir(id, corpo, atorDe(req));
  }

  @Post(":id/anonimizar")
  @HttpCode(200)
  @RestritoAGestor()
  @Permite("cadastros", "gerenciar")
  @Header("Cache-Control", "no-store")
  async anonimizar(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: RequisicaoAutenticada,
  ): Promise<PessoaDto> {
    return this.pessoas.anonimizar(id, atorDe(req));
  }
}
