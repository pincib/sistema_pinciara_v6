import { describe, expect, it } from "vitest";
import { imovelAptoOportunidade } from "./imoveis.schemas.js";

describe("imovelAptoOportunidade", () => {
  it("aceita imóvel com cadastro completo, de qualquer tipo", () => {
    expect(imovelAptoOportunidade({ pendente: false })).toBe(true);
  });

  it("recusa imóvel pendente", () => {
    expect(imovelAptoOportunidade({ pendente: true })).toBe(false);
  });
});
