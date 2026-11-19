import { Module } from "@nestjs/common";
import { NucleoModule } from "../nucleo/nucleo.module.js";
import { AvisosController } from "./avisos.controller.js";
import { AvisosService } from "./avisos.service.js";

@Module({
  imports: [NucleoModule],
  controllers: [AvisosController],
  providers: [AvisosService],
  exports: [AvisosService],
})
export class AvisosModule {}
