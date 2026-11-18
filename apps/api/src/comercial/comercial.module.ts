import { Module } from "@nestjs/common";
import { CadastrosModule } from "../cadastros/cadastros.module.js";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { FollowUpsController } from "./leads/follow-ups.controller.js";
import { LeadProviders } from "./leads/lead-providers.js";
import { LeadsController } from "./leads/leads.controller.js";
import { LeadsRepository } from "./leads/leads.repository.js";
import { LeadsService } from "./leads/leads.service.js";

@Module({
  imports: [NucleoModule, CadastrosModule],
  controllers: [LeadsController, FollowUpsController],
  providers: [LeadsRepository, LeadsService, LeadProviders],
  exports: [LeadsRepository, LeadsService],
})
export class ComercialModule {}
