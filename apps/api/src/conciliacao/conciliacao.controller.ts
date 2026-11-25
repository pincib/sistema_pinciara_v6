import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import {
  type EnviarArquivoBancarioInput,
  EnviarArquivoBancarioSchema,
  type FiltroConciliacaoItensInput,
  FiltroConciliacaoItensSchema,
  type ResolverConciliacaoItemInput,
  ResolverConciliacaoItemSchema,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../shared-kernel/zod-validacao.pipe.js";
import { ConciliacaoService } from "./conciliacao.service.js";

function atorDe(req: RequisicaoAutenticada) {
  return { usuarioId: req.usuario?.id ?? null, ip: req.ip ?? null };
}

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
    @Body(new ZodValidationPipe(EnviarArquivoBancarioSchema, { camposBrutos: ["conteudo"] }))
    corpo: EnviarArquivoBancarioInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.conciliacao.enviarArquivo(corpo, atorDe(req));
  }

  @Get("itens")
  @Permite("conciliacao", "ler")
  @Header("Cache-Control", "no-store")
  async listarItens(
    @Query(new ZodValidationPipe(FiltroConciliacaoItensSchema)) filtro: FiltroConciliacaoItensInput,
  ) {
    return this.conciliacao.listarItens(filtro);
  }

  @Post("itens/:id/resolver")
  @HttpCode(200)
  @Permite("conciliacao", "escrever")
  @Header("Cache-Control", "no-store")
  async resolverItem(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(ResolverConciliacaoItemSchema)) corpo: ResolverConciliacaoItemInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.conciliacao.resolverItem(id, corpo.justificativa, atorDe(req));
  }
}
