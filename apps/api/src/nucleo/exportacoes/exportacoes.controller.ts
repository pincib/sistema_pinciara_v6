import { Controller, Get, Inject, Param, Query, Req, Res } from "@nestjs/common";
import {
  DominioErro,
  type ExportacaoQueryInput,
  ExportacaoQuerySchema,
  LISTAGENS_EXPORTACAO,
  type ListagemExportacao,
} from "@pinciara/shared";
import type { Response } from "express";
import { z } from "zod";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import type { RequisicaoAutenticada } from "../auth/sessao.guard.js";
import { Modulo, SomenteSessao } from "../modulos.registry.js";
import { ExportacoesService } from "./exportacoes.service.js";

const ListagemSchema = z.enum(LISTAGENS_EXPORTACAO, {
  error: "Listagem de exportação inválida",
});

@Modulo("nucleo")
@Controller("exportacoes")
export class ExportacoesController {
  constructor(@Inject(ExportacoesService) private readonly exportacoes: ExportacoesService) {}

  @Get(":listagem")
  @SomenteSessao()
  async exportar(
    @Param("listagem", new ZodValidationPipe(ListagemSchema)) listagem: ListagemExportacao,
    @Query(new ZodValidationPipe(ExportacaoQuerySchema)) query: ExportacaoQueryInput,
    @Req() req: RequisicaoAutenticada,
    @Res() res: Response,
  ): Promise<void> {
    if (!req.usuario) {
      throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
    }

    const resultado = await this.exportacoes.exportar(listagem, query, {
      id: req.usuario.id,
      perfil: req.usuario.perfil,
      ip: req.ip ?? null,
    });

    res.setHeader("Content-Type", resultado.contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${resultado.nomeArquivo}"`);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.status(200).send(resultado.buffer);
  }
}
