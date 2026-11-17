import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  ParseIntPipe,
  Put,
  Req,
} from "@nestjs/common";
import { type AtualizarModeloContratoInput, AtualizarModeloContratoSchema } from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { ModelosDocumentosService } from "./modelos-documentos.service.js";

@Modulo("contratos")
@Controller("modelos-contrato")
export class ModelosContratoController {
  constructor(
    @Inject(ModelosDocumentosService) private readonly documentos: ModelosDocumentosService,
  ) {}

  @Get()
  @Permite("contratos", "ler")
  @Header("Cache-Control", "no-store")
  async listar() {
    return this.documentos.listarModelos();
  }

  @Put(":id")
  @Permite("contratos", "gerenciar")
  @Header("Cache-Control", "no-store")
  async atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarModeloContratoSchema)) corpo: AtualizarModeloContratoInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.documentos.atualizarModelo(id, corpo, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
  }
}
