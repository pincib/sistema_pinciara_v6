import { Controller, Get } from "@nestjs/common";

@Controller("health")
export class HealthController {
  @Get()
  verificar(): { ok: boolean } {
    return { ok: true };
  }
}
