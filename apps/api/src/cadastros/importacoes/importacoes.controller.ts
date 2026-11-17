import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Req,
} from "@nestjs/common";
import {
  type CriarLoteImportacaoInput,
  CriarLoteImportacaoSchema,
  type MapeamentoImportacaoInput,
  MapeamentoImportacaoSchema,
} from "@pinciara/shared";
import { z } from "zod";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { ImportacoesService } from "./importacoes.service.js";

const LoteUuidSchema = z.string().uuid("Identificador de lote inválido");

function atorDe(req: RequisicaoAutenticada) {
  return { usuarioId: req.usuario?.id ?? null, ip: req.ip ?? null };
}

@Modulo("cadastros")
@Controller("importacoes")
export class ImportacoesController {
  constructor(@Inject(ImportacoesService) private readonly importacoes: ImportacoesService) {}

  @Post()
  @Permite("cadastros", "escrever")
  @Header("Cache-Control", "no-store")
  async criarLote(
    @Body(new ZodValidationPipe(CriarLoteImportacaoSchema)) corpo: CriarLoteImportacaoInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.importacoes.criarLote(corpo, atorDe(req));
  }

  @Get(":lote")
  @Permite("cadastros", "escrever")
  @Header("Cache-Control", "no-store")
  async buscarLote(@Param("lote", new ZodValidationPipe(LoteUuidSchema)) lote: string) {
    return this.importacoes.buscarPorUuid(lote);
  }

  @Put(":lote/mapeamento")
  @Permite("cadastros", "escrever")
  @Header("Cache-Control", "no-store")
  async salvarMapeamento(
    @Param("lote", new ZodValidationPipe(LoteUuidSchema)) lote: string,
    @Body(new ZodValidationPipe(MapeamentoImportacaoSchema)) corpo: MapeamentoImportacaoInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.importacoes.salvarMapeamento(lote, corpo, atorDe(req));
  }

  @Post(":lote/validar")
  @HttpCode(200)
  @Permite("cadastros", "escrever")
  @Header("Cache-Control", "no-store")
  async validar(@Param("lote", new ZodValidationPipe(LoteUuidSchema)) lote: string) {
    return this.importacoes.validarDryRun(lote);
  }

  @Post(":lote/gravar")
  @HttpCode(200)
  @Permite("cadastros", "escrever")
  @Header("Cache-Control", "no-store")
  async gravar(
    @Param("lote", new ZodValidationPipe(LoteUuidSchema)) lote: string,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.importacoes.gravarLote(lote, atorDe(req));
  }

  @Post(":lote/desfazer")
  @HttpCode(200)
  @Permite("cadastros", "gerenciar")
  @Header("Cache-Control", "no-store")
  async desfazer(
    @Param("lote", new ZodValidationPipe(LoteUuidSchema)) lote: string,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.importacoes.desfazerLote(lote, atorDe(req));
  }
}
