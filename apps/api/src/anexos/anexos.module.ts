import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { AnexosController } from "./anexos.controller.js";
import { AnexosRepository } from "./anexos.repository.js";
import { AnexosService } from "./anexos.service.js";
import { AnexosVoterService } from "./anexos.voter.js";
import { AnexosLixeiraProvider } from "./anexos-lixeira.provider.js";
import {
  ARMAZENAMENTO_ANEXOS_TOKEN,
  DriveArmazenamentoDesligado,
  MemoriaArmazenamento,
} from "./armazenamento.port.js";

@Module({
  imports: [NucleoModule],
  controllers: [AnexosController],
  providers: [
    {
      provide: ARMAZENAMENTO_ANEXOS_TOKEN,
      useFactory: () => {
        if (process.env.ANEXOS_DRIVER?.trim() === "drive" && process.env.NODE_ENV !== "test") {
          return new DriveArmazenamentoDesligado();
        }
        return new MemoriaArmazenamento();
      },
    },
    AnexosRepository,
    AnexosVoterService,
    AnexosService,
    AnexosLixeiraProvider,
  ],
  exports: [AnexosRepository, AnexosVoterService, AnexosService, ARMAZENAMENTO_ANEXOS_TOKEN],
})
export class AnexosModule {}
