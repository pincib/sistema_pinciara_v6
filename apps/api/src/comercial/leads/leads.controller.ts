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
  Res,
} from "@nestjs/common";
import {
  type AlterarEtapaLeadInput,
  AlterarEtapaLeadSchema,
  type AtualizarLeadInput,
  AtualizarLeadSchema,
  type CorrigirLeadInput,
  CorrigirLeadSchema,
  type CriarFollowUpLeadInput,
  CriarFollowUpLeadSchema,
  type CriarLeadInput,
  CriarLeadSchema,
  DominioErro,
  type FiltroLeadsInput,
  FiltroLeadsSchema,
  type PerderLeadInput,
  PerderLeadSchema,
  type PromoverLeadInput,
  PromoverLeadSchema,
  type QueryWhatsappLeadInput,
  QueryWhatsappLeadSchema,
  type ReativarLeadInput,
  ReativarLeadSchema,
  type ReatribuirLeadInput,
  ReatribuirLeadSchema,
  type RegistrarInteracaoLeadInput,
  RegistrarInteracaoLeadSchema,
  type RegistrarWhatsappLeadInput,
  RegistrarWhatsappLeadSchema,
} from "@pinciara/shared";
import type { Response } from "express";
import { z } from "zod";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../../shared-kernel/zod-validacao.pipe.js";
import { atorComercialDe } from "../lead.policy.js";
import { ImoveisSemelhantesService } from "./imoveis-semelhantes.service.js";
import { LeadsService } from "./leads.service.js";

const NotificarOportunidadeSchema = z.object({ imovel_id: z.number().int().positive() });

function atorDe(req: RequisicaoAutenticada) {
  return atorComercialDe(req);
}

@Modulo("comercial")
@Controller("leads")
export class LeadsController {
  constructor(
    @Inject(LeadsService) private readonly leads: LeadsService,
    @Inject(ImoveisSemelhantesService) private readonly semelhantes: ImoveisSemelhantesService,
  ) {}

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

  @Post(":id/interacoes")
  @Permite("comercial", "escrever")
  @Header("Cache-Control", "no-store")
  async registrarInteracao(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(RegistrarInteracaoLeadSchema)) corpo: RegistrarInteracaoLeadInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.leads.registrarInteracao(id, corpo, atorDe(req));
  }

  @Post(":id/follow-ups")
  @Permite("comercial", "escrever")
  @Header("Cache-Control", "no-store")
  async criarFollowUp(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(CriarFollowUpLeadSchema)) corpo: CriarFollowUpLeadInput,
    @Req() req: RequisicaoAutenticada,
    @Res({ passthrough: true }) res: Response,
  ) {
    const resultado = await this.leads.criarFollowUp(id, corpo, atorDe(req));
    res.status(resultado.duplicado ? 200 : 201);
    return resultado;
  }

  @Post(":id/reatribuir")
  @Permite("comercial", "gerenciar")
  @Header("Cache-Control", "no-store")
  async reatribuir(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(ReatribuirLeadSchema)) corpo: ReatribuirLeadInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.leads.reatribuir(id, corpo, atorDe(req));
  }

  @Post(":id/corrigir")
  @HttpCode(200)
  @Permite("comercial", "escrever")
  @Header("Cache-Control", "no-store")
  async corrigir(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(CorrigirLeadSchema)) corpo: CorrigirLeadInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.leads.corrigir(id, corpo, atorDe(req));
  }

  @Post(":id/promover")
  @HttpCode(200)
  @Permite("comercial", "escrever")
  @Header("Cache-Control", "no-store")
  async promover(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(PromoverLeadSchema)) corpo: PromoverLeadInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.leads.promover(id, corpo, atorDe(req));
  }

  @Get(":id/imoveis-semelhantes")
  @Permite("comercial", "ler")
  @Header("Cache-Control", "no-store")
  async imoveisSemelhantes(@Param("id", ParseIntPipe) id: number) {
    return this.semelhantes.sugerir(id);
  }

  @Get("por-imovel/:imovelId")
  @Permite("comercial", "ler")
  @Header("Cache-Control", "no-store")
  async leadsPorImovel(@Param("imovelId", ParseIntPipe) imovelId: number) {
    return this.semelhantes.leadsInteressados(imovelId);
  }

  @Post(":id/notificar-oportunidade")
  @Permite("comercial", "escrever")
  async notificarOportunidade(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(NotificarOportunidadeSchema)) corpo: { imovel_id: number },
    @Req() req: RequisicaoAutenticada,
  ) {
    if (!req.usuario?.id) {
      throw new DominioErro("NAO_AUTENTICADO", "Sessão não autenticada");
    }
    return this.semelhantes.notificarOportunidade(req.usuario.id, id, corpo.imovel_id);
  }

  @Get(":id/whatsapp")
  @Permite("comercial", "ler")
  @Header("Cache-Control", "no-store")
  async gerarWhatsapp(
    @Param("id", ParseIntPipe) id: number,
    @Query(new ZodValidationPipe(QueryWhatsappLeadSchema)) query: QueryWhatsappLeadInput,
  ) {
    return this.leads.gerarWhatsapp(id, query);
  }

  @Post(":id/whatsapp/registro")
  @Permite("comercial", "escrever")
  @Header("Cache-Control", "no-store")
  async registrarWhatsapp(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(RegistrarWhatsappLeadSchema)) corpo: RegistrarWhatsappLeadInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.leads.registrarWhatsapp(id, corpo, atorDe(req));
  }
}
