import { describe, expect, it } from "vitest";
import { DominioErro, mapearErroTriggerPostgres, STATUS_POR_CODIGO_ERRO } from "./erros.js";

describe("erros", () => {
  it("mapeia todos os códigos mínimos ao status HTTP esperado", () => {
    expect(STATUS_POR_CODIGO_ERRO).toEqual({
      VALIDACAO: 400,
      NAO_AUTENTICADO: 401,
      CSRF_INVALIDO: 403,
      SEM_PERMISSAO: 403,
      NAO_ENCONTRADO: 404,
      CONFLITO_VERSAO: 409,
      DEPENDENCIA: 409,
      REGRA_NEGOCIO: 422,
      MES_FECHADO: 423,
      DESLIGADO: 503,
      ERRO_INTERNO: 500,
    });

    const erro = new DominioErro("MES_FECHADO", "Competência 2026-10 fechada");
    expect(erro.status).toBe(423);
    expect(erro.codigo).toBe("MES_FECHADO");
    expect(erro.message).toBe("Competência 2026-10 fechada");
  });

  it("traduz mensagem de trigger no formato CODIGO: texto", () => {
    const cotas = mapearErroTriggerPostgres("REGRA_NEGOCIO: COTAS_NAO_SOMAM_100");
    expect(cotas).toBeInstanceOf(DominioErro);
    expect(cotas?.codigo).toBe("REGRA_NEGOCIO");
    expect(cotas?.status).toBe(422);
    expect(cotas?.message).toBe("COTAS_NAO_SOMAM_100");

    const fechado = mapearErroTriggerPostgres("MES_FECHADO: 2026-10");
    expect(fechado?.status).toBe(423);

    expect(mapearErroTriggerPostgres("duplicate key value violates unique constraint")).toBeNull();
  });
});
