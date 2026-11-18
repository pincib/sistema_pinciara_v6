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
  type AtualizarNotaInput,
  AtualizarNotaSchema,
  type CriarNotaInput,
  CriarNotaSchema,
  DominioErro,
  type FavoritarNotaInput,
  FavoritarNotaSchema,
  type FiltroNotasInput,
  FiltroNotasSchema,
  type MoverNotaInput,
  MoverNotaSchema,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { NotasService } from "./notas.service.js";

function atorObrigatorio(req: RequisicaoAutenticada) {
  if (!req.usuario) {
    throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
  }
  return { id: req.usuario.id, perfil: req.usuario.perfil, ip: req.ip ?? null };
}

@Modulo("produtividade")
@Controller("notas")
export class NotasController {
  constructor(@Inject(NotasService) private readonly notas: NotasService) {}

  @Get()
  @Permite("produtividade", "ler")
  @Header("Cache-Control", "no-store")
  async listar(@Query(new ZodValidationPipe(FiltroNotasSchema)) filtro: FiltroNotasInput) {
    return this.notas.listar(filtro);
  }

  @Post()
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async criar(
    @Body(new ZodValidationPipe(CriarNotaSchema)) corpo: CriarNotaInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    const u = atorObrigatorio(req);
    return this.notas.criar(corpo, { id: u.id, ip: u.ip });
  }

  @Get(":id")
  @Permite("produtividade", "ler")
  @Header("Cache-Control", "no-store")
  async buscarPorId(@Param("id", ParseIntPipe) id: number) {
    return this.notas.buscarPorId(id);
  }

  @Patch(":id")
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarNotaSchema)) corpo: AtualizarNotaInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.notas.atualizar(id, corpo, atorObrigatorio(req));
  }

  @Delete(":id")
  @HttpCode(204)
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async remover(@Param("id", ParseIntPipe) id: number, @Req() req: RequisicaoAutenticada) {
    await this.notas.enviarParaLixeira(id, atorObrigatorio(req));
  }

  @Post(":id/mover")
  @HttpCode(200)
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async mover(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(MoverNotaSchema)) corpo: MoverNotaInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.notas.mover(id, corpo, atorObrigatorio(req));
  }

  @Get(":id/versoes")
  @Permite("produtividade", "ler")
  @Header("Cache-Control", "no-store")
  async listarVersoes(@Param("id", ParseIntPipe) id: number) {
    return this.notas.listarVersoes(id);
  }

  @Post(":id/versoes/:versao/restaurar")
  @HttpCode(200)
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async restaurarVersao(
    @Param("id", ParseIntPipe) id: number,
    @Param("versao", ParseIntPipe) versao: number,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.notas.restaurarVersao(id, versao, atorObrigatorio(req));
  }

  @Post(":id/favorito")
  @HttpCode(200)
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async favoritar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(FavoritarNotaSchema)) corpo: FavoritarNotaInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.notas.favoritar(id, corpo, atorObrigatorio(req));
  }

  @Post(":id/arquivar")
  @HttpCode(200)
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async arquivar(@Param("id", ParseIntPipe) id: number, @Req() req: RequisicaoAutenticada) {
    return this.notas.definirArquivamento(id, true, atorObrigatorio(req));
  }

  @Post(":id/desarquivar")
  @HttpCode(200)
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async desarquivar(@Param("id", ParseIntPipe) id: number, @Req() req: RequisicaoAutenticada) {
    return this.notas.definirArquivamento(id, false, atorObrigatorio(req));
  }
}
