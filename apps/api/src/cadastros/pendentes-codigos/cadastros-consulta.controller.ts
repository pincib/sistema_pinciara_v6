import { Controller, Get, Header, Inject, Param, Req } from "@nestjs/common";
import { DominioErro } from "@pinciara/shared";
import { z } from "zod";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { CadastrosConsultaService } from "./cadastros-consulta.service.js";

const CodigoParamSchema = z
  .string()
  .trim()
  .min(2, "Informe um código válido")
  .max(40, "Código muito longo");

@Modulo("cadastros")
@Controller("cadastros")
export class CadastrosConsultaController {
  constructor(
    @Inject(CadastrosConsultaService)
    private readonly consulta: CadastrosConsultaService,
  ) {}

  @Get("pendentes")
  @Permite("cadastros", "ler")
  @Header("Cache-Control", "no-store")
  async listarPendentes() {
    return this.consulta.listarPendentes();
  }

  @Get("codigos/:codigo")
  @Permite("cadastros", "ler")
  @Header("Cache-Control", "no-store")
  async buscarPorCodigo(
    @Param("codigo", new ZodValidationPipe(CodigoParamSchema)) codigo: string,
    @Req() req: RequisicaoAutenticada,
  ) {
    if (!req.usuario) {
      throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
    }
    return this.consulta.buscarPorCodigo(codigo, {
      usuarioId: req.usuario.id,
      perfil: req.usuario.perfil,
    });
  }
}
