import { Body, Controller, Get, Header, HttpCode, Inject, Post, Put, Req } from "@nestjs/common";
import { type AtualizarModeloMensagemInput, AtualizarModeloMensagemSchema } from "@pinciara/shared";
import type { RequisicaoAutenticada } from "../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../nucleo/modulos.registry.js";
import { ZodValidationPipe } from "../shared-kernel/zod-validacao.pipe.js";
import { LeadsService } from "./leads/leads.service.js";
import { ModelosMensagemService } from "./modelos-mensagem.service.js";
import { RodizioService } from "./rodizio.js";
import { SlaService } from "./sla.js";

function atorDe(req: RequisicaoAutenticada) {
  return { usuarioId: req.usuario?.id ?? null, ip: req.ip ?? null };
}

@Modulo("comercial")
@Controller("comercial")
export class ComercialController {
  constructor(
    @Inject(RodizioService) private readonly rodizio: RodizioService,
    @Inject(SlaService) private readonly sla: SlaService,
    @Inject(LeadsService) private readonly leads: LeadsService,
    @Inject(ModelosMensagemService) private readonly modelos: ModelosMensagemService,
  ) {}

  @Get("modelos/followup")
  @Permite("comercial", "ler")
  @Header("Cache-Control", "no-store")
  async obterModeloFollowUp() {
    return this.modelos.obterModelo("followup_lead");
  }

  @Put("modelos/followup")
  @Permite("comercial", "escrever")
  @Header("Cache-Control", "no-store")
  async atualizarModeloFollowUp(
    @Body(new ZodValidationPipe(AtualizarModeloMensagemSchema))
    corpo: AtualizarModeloMensagemInput,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.modelos.atualizarModelo("followup_lead", corpo, atorDe(req));
  }

  @Get("contatos-invalidos")
  @Permite("comercial", "ler")
  @Header("Cache-Control", "no-store")
  async listarContatosInvalidos() {
    return this.leads.listarContatosInvalidos();
  }

  @Get("rodizio")
  @Permite("comercial", "ler")
  @Header("Cache-Control", "no-store")
  async obterRodizio(@Req() req: RequisicaoAutenticada) {
    await this.sla.processarVencidos(atorDe(req));
    return this.rodizio.obterEstadoRodizio();
  }

  @Post("sla/processar")
  @HttpCode(200)
  @Permite("comercial", "gerenciar")
  @Header("Cache-Control", "no-store")
  async processarSla(@Req() req: RequisicaoAutenticada) {
    return this.sla.processarVencidos(atorDe(req));
  }
}
