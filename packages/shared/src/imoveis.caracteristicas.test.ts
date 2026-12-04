import { describe, expect, it } from "vitest";
import { caracteristicasPara } from "./imoveis.caracteristicas.js";

const chaves = (f: "residencial" | "comercial", t: "apartamento" | "casa" | "loja" | "galpao") =>
  caracteristicasPara(f, t).map((c) => c.chave);

describe("caracteristicasPara", () => {
  it("muda a metragem conforme finalidade e tipo, sem chaves repetidas", () => {
    expect(chaves("residencial", "apartamento")).toContain("area_privativa");
    expect(chaves("residencial", "casa")).toContain("topografia");
    expect(chaves("comercial", "loja")).toContain("vao_livre");
    expect(chaves("comercial", "loja")).not.toContain("area_privativa");
    expect(chaves("comercial", "galpao")).toContain("area_manobra");
    for (const lista of [
      chaves("residencial", "apartamento"),
      chaves("comercial", "galpao"),
      chaves("residencial", "casa"),
    ]) {
      expect(new Set(lista).size).toBe(lista.length);
    }
  });
});
