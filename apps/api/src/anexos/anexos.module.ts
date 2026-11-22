import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { AnexosController } from "./anexos.controller.js";
import { AnexosRepository } from "./anexos.repository.js";
import { AnexosService } from "./anexos.service.js";
import { AnexosVoterService } from "./anexos.voter.js";
import { AnexosLixeiraProvider } from "./anexos-lixeira.provider.js";
import {
  ARMAZENAMENTO_ANEXOS_TOKEN,
  type ArmazenamentoAnexos,
  DriveArmazenamentoDesligado,
  MemoriaArmazenamento,
} from "./armazenamento.port.js";

export function criarArmazenamentoAnexos(
  env: NodeJS.ProcessEnv = process.env,
): ArmazenamentoAnexos {
  const nodeEnv = env.NODE_ENV?.trim();
  const driver = env.ANEXOS_DRIVER?.trim();
  if (nodeEnv === "production") {
    return new DriveArmazenamentoDesligado();
  }
  if (driver === "drive" && nodeEnv !== "test") {
    return new DriveArmazenamentoDesligado();
  }
  return new MemoriaArmazenamento();
}

@Module({
  imports: [NucleoModule],
  controllers: [AnexosController],
  providers: [
    {
      provide: ARMAZENAMENTO_ANEXOS_TOKEN,
      useFactory: () => criarArmazenamentoAnexos(),
    },
    AnexosRepository,
    AnexosVoterService,
    AnexosService,
    AnexosLixeiraProvider,
  ],
  exports: [AnexosRepository, AnexosVoterService, AnexosService, ARMAZENAMENTO_ANEXOS_TOKEN],
})
export class AnexosModule {}
