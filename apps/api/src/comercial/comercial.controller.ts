import { Controller, Get, Header, HttpCode, Inject, Post, Req } from "@nestjs/common";
import type { RequisicaoAutenticada } from "../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../nucleo/modulos.registry.js";
import { LeadsService } from "./leads/leads.service.js";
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
  ) {}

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
