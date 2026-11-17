import { Controller, Get } from "@nestjs/common";
import { RotaPublica } from "../nucleo/modulos.registry.js";

@Controller("health")
export class HealthController {
  @Get()
  @RotaPublica()
  verificar(): { ok: boolean } {
    return { ok: true };
  }
}
