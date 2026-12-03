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
import { DriveArmazenamento, lerCredencialGoogle } from "./drive-armazenamento.js";

export function criarArmazenamentoAnexos(
  env: NodeJS.ProcessEnv = process.env,
): ArmazenamentoAnexos {
  const nodeEnv = env.NODE_ENV?.trim();
  const driver = env.ANEXOS_DRIVER?.trim();
  const querDrive = nodeEnv === "production" || (driver === "drive" && nodeEnv !== "test");
  if (!querDrive) {
    return new MemoriaArmazenamento();
  }
  const credencial = env.GOOGLE_CREDENCIAL?.trim();
  const pastaId = env.GOOGLE_DRIVE_PASTA_ID?.trim();
  if (!credencial || !pastaId) {
    return new DriveArmazenamentoDesligado();
  }
  const appUrl = env.APP_URL?.trim();
  return new DriveArmazenamento({
    credencial: lerCredencialGoogle(credencial),
    pastaId,
    origemApp: appUrl ? new URL(appUrl).origin : undefined,
  });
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
