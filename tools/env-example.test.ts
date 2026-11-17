import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const CHAVES_OBRIGATORIAS_ENV = [
  "DATABASE_URL",
  "DATABASE_URL_TEST",
  "DATABASE_URL_MIGRACAO",
  "SESSAO_SEGREDO",
  "CRON_SECRET",
  "GOOGLE_DRIVE_PASTA_ID",
  "GOOGLE_CREDENCIAL",
  "APP_URL",
  "FUSO_HORARIO",
  "DEV_PORTA_API",
  "DEV_PORTA_WEB",
  "DEV_PORTA_DB",
] as const;

describe(".env.example", () => {
  it("lista todas as variáveis esperadas sem nenhum valor preenchido", () => {
    const caminho = resolve(process.cwd(), ".env.example");
    const linhas = readFileSync(caminho, "utf8").split(/\r?\n/);
    const mapa = new Map<string, string>();

    for (const linhaBruta of linhas) {
      const linha = linhaBruta.trim();
      if (linha.length === 0 || linha.startsWith("#")) {
        continue;
      }
      const sep = linha.indexOf("=");
      expect(sep).toBeGreaterThan(0);
      const chave = linha.slice(0, sep).trim();
      const valor = linha.slice(sep + 1).trim();
      mapa.set(chave, valor);
    }

    for (const chave of CHAVES_OBRIGATORIAS_ENV) {
      expect(mapa.has(chave)).toBe(true);
      expect(mapa.get(chave)).toBe("");
    }
  });
});
