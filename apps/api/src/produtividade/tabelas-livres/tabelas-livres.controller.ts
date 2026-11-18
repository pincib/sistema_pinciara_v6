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
  Req,
  Res,
} from "@nestjs/common";
import {
  type AtualizarEsquemaTabelaLivreInput,
  AtualizarEsquemaTabelaLivreSchema,
  type AtualizarLinhaTabelaLivreInput,
  AtualizarLinhaTabelaLivreSchema,
  type AtualizarTabelaLivreInput,
  AtualizarTabelaLivreSchema,
  type CriarLinhaTabelaLivreInput,
  CriarLinhaTabelaLivreSchema,
  type CriarTabelaLivreInput,
  CriarTabelaLivreSchema,
  DominioErro,
  type ImportarTabelaLivreCsvInput,
  ImportarTabelaLivreCsvSchema,
} from "@pinciara/shared";
import type { Response } from "express";
import { atorComercialDe } from "../../comercial/lead.policy.js";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { TabelasLivresService } from "./tabelas-livres.service.js";

function atorObrigatorio(req: RequisicaoAutenticada) {
  if (!req.usuario) {
    throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
  }
  return { id: req.usuario.id, perfil: req.usuario.perfil, ip: req.ip ?? null };
}

@Modulo("produtividade")
@Controller("tabelas-livres")
export class TabelasLivresController {
  constructor(@Inject(TabelasLivresService) private readonly tabelasLivres: TabelasLivresService) {}

  @Get()
  @Permite("produtividade", "ler")
  @Header("Cache-Control", "no-store")
  async listar() {
    return this.tabelasLivres.listar();
  }

  @Post()
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async criar(
    @Body(new ZodValidationPipe(CriarTabelaLivreSchema)) corpo: CriarTabelaLivreInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.tabelasLivres.criar(corpo, atorComercialDe(req));
  }

  @Get(":id")
  @Permite("produtividade", "ler")
  @Header("Cache-Control", "no-store")
  async buscarPorId(@Param("id", ParseIntPipe) id: number) {
    return this.tabelasLivres.buscarPorId(id);
  }

  @Patch(":id")
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarTabelaLivreSchema)) corpo: AtualizarTabelaLivreInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.tabelasLivres.atualizar(id, corpo, atorComercialDe(req));
  }

  @Delete(":id")
  @HttpCode(204)
  @Permite("produtividade", "gerenciar")
  @Header("Cache-Control", "no-store")
  async remover(@Param("id", ParseIntPipe) id: number, @Req() req: RequisicaoAutenticada) {
    await this.tabelasLivres.remover(id, atorComercialDe(req));
  }

  @Put(":id/esquema")
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async atualizarEsquema(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarEsquemaTabelaLivreSchema))
    corpo: AtualizarEsquemaTabelaLivreInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.tabelasLivres.atualizarEsquema(id, corpo, atorObrigatorio(req));
  }

  @Get(":id/linhas")
  @Permite("produtividade", "ler")
  @Header("Cache-Control", "no-store")
  async listarLinhas(@Param("id", ParseIntPipe) id: number) {
    return this.tabelasLivres.listarLinhas(id);
  }

  @Post(":id/linhas")
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async criarLinha(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(CriarLinhaTabelaLivreSchema)) corpo: CriarLinhaTabelaLivreInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.tabelasLivres.criarLinha(id, corpo, atorComercialDe(req));
  }

  @Patch(":id/linhas/:linhaId")
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async atualizarLinha(
    @Param("id", ParseIntPipe) id: number,
    @Param("linhaId", ParseIntPipe) linhaId: number,
    @Body(new ZodValidationPipe(AtualizarLinhaTabelaLivreSchema))
    corpo: AtualizarLinhaTabelaLivreInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.tabelasLivres.atualizarLinha(id, linhaId, corpo, atorComercialDe(req));
  }

  @Delete(":id/linhas/:linhaId")
  @HttpCode(204)
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async removerLinha(
    @Param("id", ParseIntPipe) id: number,
    @Param("linhaId", ParseIntPipe) linhaId: number,
  ) {
    await this.tabelasLivres.removerLinha(id, linhaId);
  }

  @Post(":id/importacao/previa")
  @HttpCode(200)
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async previaImportacao(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(ImportarTabelaLivreCsvSchema)) corpo: ImportarTabelaLivreCsvInput,
  ) {
    return this.tabelasLivres.previaImportacaoCsv(id, corpo);
  }

  @Post(":id/importacao/gravar")
  @HttpCode(200)
  @Permite("produtividade", "escrever")
  @Header("Cache-Control", "no-store")
  async gravarImportacao(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(ImportarTabelaLivreCsvSchema)) corpo: ImportarTabelaLivreCsvInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.tabelasLivres.gravarImportacaoCsv(id, corpo, atorComercialDe(req));
  }

  @Get(":id/exportacao.csv")
  @Permite("produtividade", "ler")
  async exportarCsv(@Param("id", ParseIntPipe) id: number, @Res() res: Response): Promise<void> {
    const buffer = await this.tabelasLivres.exportarCsv(id);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="tabela-${id}.csv"`);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.status(200).send(buffer);
  }
}
