import { Controller, Inject, Post } from "@nestjs/common";
import { AvisosService } from "../avisos/avisos.service.js";
import { AtualizacaoBimestralService } from "../negocios/atualizacao-bimestral.service.js";
import { Modulo, SomenteCron } from "../nucleo/modulos.registry.js";

@Modulo("jobs")
@Controller("jobs")
export class JobsController {
  constructor(
    @Inject(AtualizacaoBimestralService)
    private readonly atualizacaoBimestral: AtualizacaoBimestralService,
    @Inject(AvisosService)
    private readonly avisos: AvisosService,
  ) {}

  @Post("ciclo-bimestral")
  @SomenteCron()
  async cicloBimestral() {
    return this.atualizacaoBimestral.executarJobCron();
  }

  @Post("alertas-vencimento")
  @SomenteCron()
  async alertasVencimento() {
    return this.avisos.gerarAlertasVencimentoCron();
  }
}
