import { Controller, Inject, Post } from "@nestjs/common";
import { AtualizacaoBimestralService } from "../negocios/atualizacao-bimestral.service.js";
import { Modulo, SomenteCron } from "../nucleo/modulos.registry.js";

@Modulo("jobs")
@Controller("jobs")
export class JobsController {
  constructor(
    @Inject(AtualizacaoBimestralService)
    private readonly atualizacaoBimestral: AtualizacaoBimestralService,
  ) {}

  @Post("ciclo-bimestral")
  @SomenteCron()
  async cicloBimestral() {
    return this.atualizacaoBimestral.executarJobCron();
  }
}
