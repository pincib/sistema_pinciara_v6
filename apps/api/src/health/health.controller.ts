import { Controller, Get, Inject, Optional, ServiceUnavailableException } from "@nestjs/common";
import { type Kysely, sql } from "kysely";
import type { BancoDados } from "../../db/types.js";
import { RotaPublica } from "../nucleo/modulos.registry.js";
import { BANCO_KYSELY } from "../shared-kernel/banco.module.js";

@Controller("health")
export class HealthController {
  constructor(@Optional() @Inject(BANCO_KYSELY) private readonly db?: Kysely<BancoDados> | null) {}

  @Get()
  @RotaPublica()
  async verificar(): Promise<{
    ok: boolean;
    banco: "ok" | "nao_configurado";
    uptime_s: number;
    memoria_rss_mb: number;
  }> {
    let banco: "ok" | "nao_configurado" = "nao_configurado";
    if (this.db) {
      try {
        await sql`SELECT 1`.execute(this.db);
        banco = "ok";
      } catch {
        throw new ServiceUnavailableException({
          ok: false,
          banco: "erro",
        });
      }
    }
    return {
      ok: true,
      banco,
      uptime_s: Math.trunc(process.uptime()),
      memoria_rss_mb: Math.trunc(process.memoryUsage().rss / (1024 * 1024)),
    };
  }
}
