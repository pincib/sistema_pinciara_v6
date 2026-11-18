import {
  Controller,
  Header,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Post,
  Req,
} from "@nestjs/common";
import type { RequisicaoAutenticada } from "../../nucleo/auth/sessao.guard.js";
import { Modulo, Permite } from "../../nucleo/modulos.registry.js";
import { atorComercialDe } from "../lead.policy.js";
import { LeadsService } from "./leads.service.js";

function atorDe(req: RequisicaoAutenticada) {
  return atorComercialDe(req);
}

@Modulo("comercial")
@Controller("follow-ups")
export class FollowUpsController {
  constructor(@Inject(LeadsService) private readonly leads: LeadsService) {}

  @Post(":id/concluir")
  @HttpCode(200)
  @Permite("comercial", "escrever")
  @Header("Cache-Control", "no-store")
  async concluir(@Param("id", ParseIntPipe) id: number, @Req() req: RequisicaoAutenticada) {
    return this.leads.alterarStatusFollowUp(id, "concluido", atorDe(req));
  }

  @Post(":id/cancelar")
  @HttpCode(200)
  @Permite("comercial", "escrever")
  @Header("Cache-Control", "no-store")
  async cancelar(@Param("id", ParseIntPipe) id: number, @Req() req: RequisicaoAutenticada) {
    return this.leads.alterarStatusFollowUp(id, "cancelado", atorDe(req));
  }
}
