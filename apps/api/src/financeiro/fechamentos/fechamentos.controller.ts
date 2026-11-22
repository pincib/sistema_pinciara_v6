import { Body, Controller, Get, Header, HttpCode, Inject, Param, Post, Req } from "@nestjs/common";
import {
  CompetenciaParamSchema,
  type FecharMesInput,
  FecharMesSchema,
  type ReabrirMesInput,
  ReabrirMesSchema,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite, RestritoAGestor } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { FechamentosService } from "./fechamentos.service.js";

function atorDe(req: RequisicaoAutenticada) {
  return { usuarioId: req.usuario?.id ?? null, ip: req.ip ?? null };
}

@Modulo("financeiro")
@Controller("financeiro")
export class FechamentosController {
  constructor(@Inject(FechamentosService) private readonly fechamentos: FechamentosService) {}

  @Get("fechamentos")
  @Permite("financeiro", "ler")
  @Header("Cache-Control", "no-store")
  async listar() {
    return this.fechamentos.listar();
  }

  @Get("fechamentos/:comp/simulacao")
  @Permite("financeiro", "ler")
  @Header("Cache-Control", "no-store")
  async simular(@Param("comp", new ZodValidationPipe(CompetenciaParamSchema)) comp: string) {
    return this.fechamentos.simular(comp);
  }

  @Post("fechamentos/:comp/fechar")
  @HttpCode(200)
  @Permite("financeiro", "gerenciar")
  @Header("Cache-Control", "no-store")
  async fechar(
    @Param("comp", new ZodValidationPipe(CompetenciaParamSchema)) comp: string,
    @Body(new ZodValidationPipe(FecharMesSchema)) corpo: FecharMesInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.fechamentos.fechar(comp, atorDe(req), corpo?.justificativa);
  }

  @Post("fechamentos/:comp/reabrir")
  @HttpCode(200)
  @RestritoAGestor()
  @Permite("financeiro", "gerenciar")
  @Header("Cache-Control", "no-store")
  async reabrir(
    @Param("comp", new ZodValidationPipe(CompetenciaParamSchema)) comp: string,
    @Body(new ZodValidationPipe(ReabrirMesSchema)) corpo: ReabrirMesInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.fechamentos.reabrir(comp, corpo.motivo, atorDe(req));
  }
}
