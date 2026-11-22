import "reflect-metadata";
import { describe, expect, it, vi } from "vitest";
import { CHAVE_PERMISSAO_ROTA, CHAVE_SOMENTE_GESTOR } from "../../src/nucleo/modulos.registry.js";
import { UsuariosController } from "../../src/nucleo/usuarios/usuarios.controller.js";
import { avancarDataPreservandoHorario } from "../../src/produtividade/agenda/agenda.service.js";
import { executarTransacaoComRetry } from "../../src/shared-kernel/banco.js";

describe("Onda 1 — Regras unitárias (Agenda BRT, Retry 40001/40P01, GET /usuarios)", () => {
  it("A-3.4: recorrência mensal em America/Sao_Paulo preserva dia local após 21h BRT", () => {
    // 2026-01-30 22:00 BRT = 2026-01-31T01:00:00.000Z
    const base = new Date("2026-01-31T01:00:00.000Z");
    const proximo = avancarDataPreservandoHorario(base, "mensal", 1, null);
    // Deve cair em 2026-02-28 22:00 BRT = 2026-03-01T01:00:00.000Z (e não 27/02 22:00 BRT)
    expect(proximo.toISOString()).toBe("2026-03-01T01:00:00.000Z");
  });

  it("A-3.2: executarTransacaoComRetry repete em 40001/40P01 e não repete outros erros", async () => {
    let tentativas = 0;
    const fakeDb = {
      transaction: () => ({
        execute: async (fn: (tx: never) => Promise<unknown>) => {
          tentativas += 1;
          if (tentativas === 1) {
            throw Object.assign(new Error("deadlock"), { code: "40P01" });
          }
          if (tentativas === 2) {
            throw Object.assign(new Error("serialization"), { code: "40001" });
          }
          return fn({} as never);
        },
      }),
    };

    const res = await executarTransacaoComRetry(fakeDb as never, async () => "ok", {
      maxTentativas: 3,
      atrasoBaseMs: 1,
    });
    expect(res).toBe("ok");
    expect(tentativas).toBe(3);

    const erroFatal = Object.assign(new Error("unique"), { code: "23505" });
    const executeFatal = vi.fn().mockRejectedValue(erroFatal);
    const fakeDbFatal = { transaction: () => ({ execute: executeFatal }) };
    await expect(
      executarTransacaoComRetry(fakeDbFatal as never, async () => "x", {
        maxTentativas: 3,
        atrasoBaseMs: 1,
      }),
    ).rejects.toThrow("unique");
    expect(executeFatal).toHaveBeenCalledTimes(1);
  });

  it("A-1.3: GET /usuarios exige RestritoAGestor no método e Permite(nucleo, ler)", () => {
    expect(Reflect.getMetadata(CHAVE_SOMENTE_GESTOR, UsuariosController.prototype.listar)).toBe(
      true,
    );
    expect(Reflect.getMetadata(CHAVE_PERMISSAO_ROTA, UsuariosController.prototype.listar)).toEqual({
      tipo: "modulo",
      modulo: "nucleo",
      acao: "ler",
    });
  });
});
