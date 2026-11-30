import { Module } from "@nestjs/common";
import { AvisosModule } from "../avisos/avisos.module.js";
import { NegociosModule } from "../negocios/negocios.module.js";
import { JobsController } from "./jobs.controller.js";
import { RetencaoLgpdService } from "./retencao-lgpd.service.js";

@Module({
  imports: [NegociosModule, AvisosModule],
  controllers: [JobsController],
  providers: [RetencaoLgpdService],
})
export class JobsModule {}
