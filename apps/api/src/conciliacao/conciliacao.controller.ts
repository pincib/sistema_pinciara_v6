import { Body, Controller, Get, Header, Inject, Post, Req } from "@nestjs/common";
import { type EnviarArquivoBancarioInput, EnviarArquivoBancarioSchema } from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../shared-kernel/zod-validacao.pipe.js";
import { ConciliacaoService } from "./conciliacao.service.js";

@Modulo("conciliacao")
@Controller("conciliacao")
export class ConciliacaoController {
  constructor(@Inject(ConciliacaoService) private readonly conciliacao: ConciliacaoService) {}

  @Get("arquivos")
  @Permite("conciliacao", "ler")
  @Header("Cache-Control", "no-store")
  async listarArquivos() {
    return this.conciliacao.listarArquivos();
  }

  @Post("arquivos")
  @Permite("conciliacao", "escrever")
  @Header("Cache-Control", "no-store")
  async enviarArquivo(
    @Body(new ZodValidationPipe(EnviarArquivoBancarioSchema)) corpo: EnviarArquivoBancarioInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.conciliacao.enviarArquivo(corpo, {
      usuarioId: req.usuario?.id ?? null,
      ip: req.ip ?? null,
    });
  }
}
