import { Controller, Get, Inject, Post } from "@nestjs/common";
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

  @Get("executar-diario")
  @SomenteCron()
  async executarDiario() {
    const [resCiclo, resAlertas] = await Promise.allSettled([
      this.atualizacaoBimestral.executarJobCron(),
      this.avisos.gerarAlertasVencimentoCron(),
    ]);
    const cicloBimestral =
      resCiclo.status === "fulfilled"
        ? resCiclo.value
        : {
            erro:
              resCiclo.reason instanceof Error ? resCiclo.reason.message : "Erro ao executar job",
          };
    const alertasVencimento =
      resAlertas.status === "fulfilled"
        ? resAlertas.value
        : {
            erro:
              resAlertas.reason instanceof Error
                ? resAlertas.reason.message
                : "Erro ao executar job",
          };
    return {
      ok: resCiclo.status === "fulfilled" && resAlertas.status === "fulfilled",
      cicloBimestral,
      alertasVencimento,
    };
  }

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
