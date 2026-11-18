import { describe, expect, it } from "vitest";
import { calcularDistribuicaoRepasse } from "../../src/financeiro/repasse/regra-base.js";

describe("4.7 — Regra base P1/P12 e rateio exato por maior resto", () => {
  it("calcula taxa somente sobre aluguel (P1/P12), soma multa/juros ao proprietário e rateia sem perder centavos", () => {
    const res = calcularDistribuicaoRepasse({
      itens: [
        { tipo: "aluguel", valor_centavos: 100_003n, repassavel: true },
        { tipo: "condominio", valor_centavos: 50_000n, repassavel: false },
      ],
      multaCentavos: 2_000n,
      jurosCentavos: 333n,
      taxaAdmPb: 1000, // 10% sobre 100003 = 10000,3 -> 10000
      proprietarios: [
        { pessoa_id: 1, cota_pb: 3333 },
        { pessoa_id: 2, cota_pb: 3333 },
        { pessoa_id: 3, cota_pb: 3334 },
      ],
    });

    // Base = aluguel repassável (100003) + multa (2000) + juros (333) = 102336 (condomínio e eventual excedente ficam fora)
    expect(res.baseTotalCentavos).toBe(102_336n);
    // Taxa = 10% só sobre aluguel (100003 * 1000 / 10000 = 10000,3 -> 10000)
    expect(res.taxaAdmTotalCentavos).toBe(10_000n);

    const somaBases = res.parcelas.reduce((acc, p) => acc + p.baseCentavos, 0n);
    const somaTaxas = res.parcelas.reduce((acc, p) => acc + p.taxaAdministracaoCentavos, 0n);
    const somaBrutosRepasse = res.parcelas.reduce(
      (acc, p) => acc + (p.baseCentavos - p.taxaAdministracaoCentavos),
      0n,
    );

    expect(somaBases).toBe(res.baseTotalCentavos);
    expect(somaTaxas).toBe(res.taxaAdmTotalCentavos);
    expect(somaBrutosRepasse + somaTaxas).toBe(res.baseTotalCentavos);
  });
});
