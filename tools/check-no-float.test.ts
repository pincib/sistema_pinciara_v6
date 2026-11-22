import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { analisarConteudoSemFloat, verificarRepositorioSemFloat } from "./check-no-float.js";

describe("check-no-float", () => {
  it("falha ao encontrar parseFloat, Number(, toFixed, Math.round ou coluna _centavos não inteira", () => {
    const amostraTs = [
      "const a = parseFloat('10.50');",
      "const b = Number('1500');",
      "const c = (10).toFixed(2);",
      "const d = Math.round(valorCentavos * 0.02);",
      "const e = Number.parseFloat('99.90');",
      "const f = Math.floor(valorCentavos / 2);",
      "const g = +valorCentavos;",
    ].join("\n");

    const violacoesTs = analisarConteudoSemFloat("apps/api/src/teste.ts", amostraTs);
    expect(violacoesTs.length).toBe(7);

    const amostraSql = `
      CREATE TABLE cobrancas (
        aluguel_centavos numeric(12,2) not null,
        multa_centavos real not null,
        juros_centavos double precision not null,
        taxa_centavos float8 not null
      );
    `;
    const violacoesSql = analisarConteudoSemFloat(
      "apps/api/db/migrations/0001_teste.ts",
      amostraSql,
    );
    expect(violacoesSql.length).toBe(4);
  });

  it("passa em código seguro com bigint, Number.isInteger, bigint em SQL e exceção comentada", () => {
    const codigoSeguro = [
      "const total = 150050n;",
      "const ok = Number.isInteger(100);",
      "const inteiro = Number.parseInt('42', 10);",
      "const m2 = metragem.toFixed(2); // dinheiro-ok: metragem em m2",
      "const sql = `CREATE TABLE exemplo (valor_centavos bigint not null, metragem numeric(10,2));`;",
    ].join("\n");

    const violacoes = analisarConteudoSemFloat("apps/api/src/seguro.ts", codigoSeguro);
    expect(violacoes).toEqual([]);
  });

  it("varre apenas os diretórios configurados em um repositório temporário", () => {
    const raiz = mkdtempSync(join(tmpdir(), "pinciara-float-"));
    try {
      mkdirSync(join(raiz, "apps/api/src"), { recursive: true });
      mkdirSync(join(raiz, "packages/shared/src"), { recursive: true });
      mkdirSync(join(raiz, "apps/web/src"), { recursive: true });
      mkdirSync(join(raiz, "apps/api/db/migrations"), { recursive: true });

      writeFileSync(join(raiz, "apps/api/src/ok.ts"), "export const x = 100n;\n");
      writeFileSync(join(raiz, "apps/web/src/ruim.ts"), "export const y = parseFloat('1.5');\n");

      const violacoes = verificarRepositorioSemFloat(raiz);
      expect(violacoes).toHaveLength(1);
      expect(violacoes[0]?.arquivo).toContain("ruim.ts");
    } finally {
      rmSync(raiz, { recursive: true, force: true });
    }
  });
});
