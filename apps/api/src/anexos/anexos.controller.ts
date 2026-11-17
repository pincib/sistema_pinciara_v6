import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
} from "@nestjs/common";
import {
  type CriarSessaoAnexoInput,
  CriarSessaoAnexoSchema,
  DominioErro,
  type ListarAnexosQueryInput,
  ListarAnexosQuerySchema,
} from "@pinciara/shared";
import type { Response } from "express";
import type { RequisicaoAutenticada } from "../nucleo/auth/sessao.guard.js";
import { Modulo, SomenteSessao } from "../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../shared-kernel/zod-validacao.pipe.js";
import type { AnexoDto } from "./anexos.repository.js";
import { AnexosService } from "./anexos.service.js";

function exigirUsuario(req: RequisicaoAutenticada) {
  if (!req.usuario) {
    throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
  }
  return {
    usuarioId: req.usuario.id,
    perfil: req.usuario.perfil,
    ip: req.ip ?? null,
  };
}

@Modulo("anexos")
@Controller("anexos")
export class AnexosController {
  constructor(@Inject(AnexosService) private readonly anexos: AnexosService) {}

  @Get()
  @SomenteSessao()
  async listar(
    @Query(new ZodValidationPipe(ListarAnexosQuerySchema)) query: ListarAnexosQueryInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    const ator = exigirUsuario(req);
    const dados = await this.anexos.listarPorEntidade(query.entidade_tipo, query.entidade_id, {
      id: ator.usuarioId,
      perfil: ator.perfil,
    });
    return { dados, total: dados.length };
  }

  @Post("sessoes")
  @SomenteSessao()
  async iniciarSessao(
    @Body(new ZodValidationPipe(CriarSessaoAnexoSchema)) corpo: CriarSessaoAnexoInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.anexos.criarSessao(corpo, exigirUsuario(req));
  }

  @Post(":id/confirmar")
  @HttpCode(200)
  @SomenteSessao()
  async confirmar(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: RequisicaoAutenticada,
  ): Promise<AnexoDto> {
    return this.anexos.confirmarUpload(id, exigirUsuario(req));
  }

  @Get(":id")
  @SomenteSessao()
  async buscarMetadados(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: RequisicaoAutenticada,
  ): Promise<AnexoDto> {
    const ator = exigirUsuario(req);
    return this.anexos.buscarMetadados(id, { id: ator.usuarioId, perfil: ator.perfil });
  }

  @Get(":id/download")
  @SomenteSessao()
  async download(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: RequisicaoAutenticada,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { stream, mime, nomeDownload, tamanhoBytes } = await this.anexos.baixarStream(
      id,
      exigirUsuario(req),
    );
    res.setHeader("Content-Type", mime);
    res.setHeader("Content-Length", String(tamanhoBytes));
    res.setHeader("Content-Disposition", `attachment; filename="${nomeDownload}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    return new StreamableFile(stream);
  }

  @Delete(":id")
  @HttpCode(204)
  @SomenteSessao()
  async apagar(
    @Param("id", ParseIntPipe) id: number,
    @Req() req: RequisicaoAutenticada,
  ): Promise<void> {
    await this.anexos.apagarParaLixeira(id, exigirUsuario(req));
  }
}
