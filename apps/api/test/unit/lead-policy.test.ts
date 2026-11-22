import { describe, expect, it } from "vitest";
import { podeEscreverNoLead } from "../../src/comercial/lead.policy.js";

describe("6.7 — LeadPolicy (regra de dono vs gestor)", () => {
  it("bloqueia corretor de escrever em lead de outro corretor e libera dono, contato avulso e gestor", () => {
    expect(
      podeEscreverNoLead({
        usuarioId: 10,
        podeGerenciarComercial: false,
        leadCorretorId: 2,
        corretoresDoUsuario: [1],
      }),
    ).toBe(false);

    expect(
      podeEscreverNoLead({
        usuarioId: 10,
        podeGerenciarComercial: false,
        leadCorretorId: 1,
        corretoresDoUsuario: [1],
      }),
    ).toBe(true);

    expect(
      podeEscreverNoLead({
        usuarioId: 10,
        podeGerenciarComercial: false,
        leadCorretorId: null,
        corretoresDoUsuario: [1],
      }),
    ).toBe(true);

    expect(
      podeEscreverNoLead({
        usuarioId: 99,
        podeGerenciarComercial: true,
        leadCorretorId: 2,
        corretoresDoUsuario: [],
      }),
    ).toBe(true);

    // Fail-closed quando usuarioId ausente e sem permissão de gerenciar
    expect(
      podeEscreverNoLead({
        usuarioId: null,
        podeGerenciarComercial: false,
        leadCorretorId: 2,
        corretoresDoUsuario: [],
      }),
    ).toBe(false);
  });
});
