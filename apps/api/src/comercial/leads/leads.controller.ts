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
  type AlterarEtapaLeadInput,
  AlterarEtapaLeadSchema,
  type AtualizarLeadInput,
  AtualizarLeadSchema,
  type CriarLeadInput,
  CriarLeadSchema,
  type FiltroLeadsInput,
  FiltroLeadsSchema,
  type PerderLeadInput,
  PerderLeadSchema,
  type ReativarLeadInput,
  ReativarLeadSchema,
} from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { LeadsService } from "./leads.service.js";

function atorDe(req: RequisicaoAutenticada) {
  return { usuarioId: req.usuario?.id ?? null, ip: req.ip ?? null };
}

@Modulo("comercial")
@Controller("leads")
export class LeadsController {
  constructor(@Inject(LeadsService) private readonly leads: LeadsService) {}

  @Get()
  @Permite("comercial", "ler")
  @Header("Cache-Control", "no-store")
  async listar(@Query(new ZodValidationPipe(FiltroLeadsSchema)) filtro: FiltroLeadsInput) {
    return this.leads.listar(filtro);
  }

  @Post()
  @Permite("comercial", "escrever")
  @Header("Cache-Control", "no-store")
  async criar(
    @Body(new ZodValidationPipe(CriarLeadSchema)) corpo: CriarLeadInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.leads.criar(corpo, atorDe(req));
  }

  @Get(":id")
  @Permite("comercial", "ler")
  @Header("Cache-Control", "no-store")
  async buscarPorId(@Param("id", ParseIntPipe) id: number) {
    return this.leads.buscarPorId(id);
  }

  @Patch(":id")
  @Permite("comercial", "escrever")
  @Header("Cache-Control", "no-store")
  async atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AtualizarLeadSchema)) corpo: AtualizarLeadInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.leads.atualizar(id, corpo, atorDe(req));
  }

  @Delete(":id")
  @HttpCode(204)
  @Permite("comercial", "gerenciar")
  @Header("Cache-Control", "no-store")
  async remover(@Param("id", ParseIntPipe) id: number, @Req() req: RequisicaoAutenticada) {
    await this.leads.remover(id, atorDe(req));
  }

  @Post(":id/etapa")
  @Permite("comercial", "escrever")
  @Header("Cache-Control", "no-store")
  async alterarEtapa(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(AlterarEtapaLeadSchema)) corpo: AlterarEtapaLeadInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.leads.alterarEtapa(id, corpo, atorDe(req));
  }

  @Post(":id/perder")
  @Permite("comercial", "escrever")
  @Header("Cache-Control", "no-store")
  async perder(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(PerderLeadSchema)) corpo: PerderLeadInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.leads.perder(id, corpo, atorDe(req));
  }

  @Post(":id/reativar")
  @Permite("comercial", "escrever")
  @Header("Cache-Control", "no-store")
  async reativar(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(ReativarLeadSchema)) corpo: ReativarLeadInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.leads.reativar(id, corpo, atorDe(req));
  }
}
