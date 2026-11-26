import { Module } from "@nestjs/common";
import { CadastrosModule } from "../cadastros/cadastros.module.js";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { ComercialController } from "./comercial.controller.js";
import { LeadPolicy } from "./lead.policy.js";
import { FollowUpsController } from "./leads/follow-ups.controller.js";
import { ImoveisSemelhantesService } from "./leads/imoveis-semelhantes.service.js";
import { LeadProviders } from "./leads/lead-providers.js";
import { LeadsController } from "./leads/leads.controller.js";
import { LeadsRepository } from "./leads/leads.repository.js";
import { LeadsService } from "./leads/leads.service.js";
import { ModelosMensagemService } from "./modelos-mensagem.service.js";
import { RodizioService } from "./rodizio.js";
import { SlaService } from "./sla.js";

@Module({
  imports: [NucleoModule, CadastrosModule],
  controllers: [LeadsController, FollowUpsController, ComercialController],
  providers: [
    LeadPolicy,
    LeadsRepository,
    LeadsService,
    ImoveisSemelhantesService,
    LeadProviders,
    RodizioService,
    SlaService,
    ModelosMensagemService,
  ],
  exports: [
    LeadPolicy,
    LeadsRepository,
    LeadsService,
    RodizioService,
    SlaService,
    ModelosMensagemService,
  ],
})
export class ComercialModule {}
