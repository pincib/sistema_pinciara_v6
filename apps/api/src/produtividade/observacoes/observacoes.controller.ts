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
  Post,
  Req,
} from "@nestjs/common";
import {
  type CriarObservacaoProdutividadeInput,
  CriarObservacaoProdutividadeSchema,
  DominioErro,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { ObservacoesService } from "./observacoes.service.js";

function usuarioObrigatorio(req: RequisicaoAutenticada) {
  if (!req.usuario) {
    throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
  }
  return { id: req.usuario.id, perfil: req.usuario.perfil, ip: req.ip ?? null };
}

@Modulo("produtividade")
@Controller()
export class ObservacoesController {
  constructor(@Inject(ObservacoesService) private readonly observacoes: ObservacoesService) {}

  @Get("kanban/cards/:id/observacoes")
  @Permite("produtividade", "ler")
  @Header("Cache-Control", "no-store")
  async listarCard(@Param("id", ParseIntPipe) id: number) {
    return this.observacoes.listarPorCard(id);
  }

  @Post("kanban/cards/:id/observacoes")
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async criarCard(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(CriarObservacaoProdutividadeSchema))
    corpo: CriarObservacaoProdutividadeInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.observacoes.criarParaCard(id, corpo, usuarioObrigatorio(req));
  }

  @Get("agenda/eventos/:id/observacoes")
  @Permite("produtividade", "ler")
  @Header("Cache-Control", "no-store")
  async listarEvento(@Param("id", ParseIntPipe) id: number, @Req() req: RequisicaoAutenticada) {
    return this.observacoes.listarPorEvento(id, usuarioObrigatorio(req));
  }

  @Post("agenda/eventos/:id/observacoes")
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async criarEvento(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(CriarObservacaoProdutividadeSchema))
    corpo: CriarObservacaoProdutividadeInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.observacoes.criarParaEvento(id, corpo, usuarioObrigatorio(req));
  }

  @Delete("produtividade/observacoes/:id")
  @HttpCode(204)
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async remover(@Param("id", ParseIntPipe) id: number, @Req() req: RequisicaoAutenticada) {
    await this.observacoes.remover(id, usuarioObrigatorio(req));
  }
}
