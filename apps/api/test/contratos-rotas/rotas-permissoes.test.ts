import "reflect-metadata";
import { Controller, Get, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { describe, expect, it } from "vitest";
import { AppModule } from "../../src/app.module.js";
import { verificarContratoRotasApp } from "../../src/nucleo/modulos.registry.js";

@Controller("rota-sem-permissao")
class RotaSemPermissaoController {
  @Get()
  insegura(): { ok: boolean } {
    return { ok: true };
  }
}

@Module({
  controllers: [RotaSemPermissaoController],
})
class ModuloInseguro {}

describe("Contrato de rotas: nenhuma rota sobe sem permissão declarada", () => {
  it("todas as rotas de AppModule possuem declaração explícita de permissão ou acesso público", async () => {
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const rotas = verificarContratoRotasApp(modulo);
    expect(rotas.length).toBeGreaterThan(0);
    expect(rotas.some((r) => r.caminho.includes("health") && r.publica)).toBe(true);
    await modulo.close();
  });

  it("falha se existir rota sem permissão declarada", async () => {
    const modulo = await Test.createTestingModule({
      imports: [ModuloInseguro],
    }).compile();

    expect(() => verificarContratoRotasApp(modulo)).toThrow(/sem permissão declarada/i);
    await modulo.close();
  });
});
