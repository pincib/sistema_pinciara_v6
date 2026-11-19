import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("10.7 — Financeiro desktop 1280 px", () => {
  test("baixa com encargos do backend, régua simulada, grade e Axe claro/escuro", async ({
    page,
  }) => {
    await page.route("**/api/v1/**", async (route) => {
      const url = route.request().url();
      const method = route.request().method();
      if (url.endsWith("/auth/sessao")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            usuario: {
              id: 1,
              nome: "Maria Gestora",
              email: "gestor@pinciara.local",
              perfil: "gestor",
              trocar_senha: false,
            },
            modulos: ["nucleo", "cadastros", "contratos", "financeiro", "avisos", "ajuda"],
            permissoes: {},
            csrf: "csrf-e2e-fin",
          }),
        });
        return;
      }
      if (url.includes("/avisos/contador")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: '{"nao_lidos":0}',
        });
        return;
      }
      if (url.includes("/financeiro/encargos/simulacao")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            cobranca_id: 101,
            status: "atrasada",
            vencimento_efetivo: "2026-11-05",
            data_pagamento: "2026-11-15",
            dias_atraso: 10,
            valor_nominal_centavos: "100000",
            multa_centavos: "2000",
            juros_centavos: "333",
            total_devido_centavos: "102333",
          }),
        });
        return;
      }
      if (url.includes("/financeiro/cobrancas") && method === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            dados: [
              {
                id: 101,
                contrato_id: 5,
                contrato_codigo: "CT00005",
                imovel_id: 10,
                imovel_codigo: "AP00010",
                competencia: "2026-11",
                vencimento_base: "2026-11-05",
                vencimento_efetivo: "2026-11-05",
                valor_nominal_centavos: "100000",
                pro_rata: false,
                dias_vigencia: 30,
                dias_mes: 30,
                status: "atrasada",
                observacoes: null,
                versao: 1,
                criado_em: "2026-11-01T10:00:00.000Z",
                atualizado_em: "2026-11-01T10:00:00.000Z",
                itens: [],
                baixas: [],
              },
            ],
            pagina: 1,
            limite: 50,
            total: 1,
          }),
        });
        return;
      }
      if (url.includes("/financeiro/inadimplencia")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            data_referencia: "2026-11-19",
            total_inadimplentes: 0,
            valor_total_nominal_centavos: "0",
            valor_total_atualizado_centavos: "0",
            faixas: [
              {
                faixa: "1-5",
                quantidade: 0,
                valor_nominal_centavos: "0",
                total_com_encargos_centavos: "0",
              },
              {
                faixa: "6-15",
                quantidade: 0,
                valor_nominal_centavos: "0",
                total_com_encargos_centavos: "0",
              },
              {
                faixa: "16-30",
                quantidade: 0,
                valor_nominal_centavos: "0",
                total_com_encargos_centavos: "0",
              },
              {
                faixa: "31-60",
                quantidade: 0,
                valor_nominal_centavos: "0",
                total_com_encargos_centavos: "0",
              },
              {
                faixa: "61-120",
                quantidade: 0,
                valor_nominal_centavos: "0",
                total_com_encargos_centavos: "0",
              },
              {
                faixa: "121+",
                quantidade: 0,
                valor_nominal_centavos: "0",
                total_com_encargos_centavos: "0",
              },
            ],
            itens: [],
          }),
        });
        return;
      }
      if (url.includes("/financeiro/regua")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            dados: [
              {
                id: 1,
                cobranca_id: 101,
                competencia: "2026-11",
                vencimento_efetivo: "2026-11-05",
                etapa: "D+10",
                status: "simulado",
                enviado_realmente: false,
                texto: "[SIMULADO D+10] Cobrança CT00005.",
                gerado_em: "2026-11-16T10:00:00.000Z",
              },
            ],
            pagina: 1,
            limite: 50,
            total: 1,
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: '{"dados":[],"total":0,"linhas":[]}',
      });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/financeiro");
    await expect(page.getByRole("heading", { name: "Financeiro" })).toBeVisible();
    await expect(page.getByText("CT00005")).toBeVisible();

    await page.getByRole("button", { name: "Dar baixa" }).click();
    await expect(page.getByText("R$ 1.023,33")).toBeVisible();
    await page.getByRole("button", { name: "Cancelar" }).click();

    await page.getByRole("tab", { name: /Inadimplência e Régua/i }).click();
    await expect(page.getByText("simulado", { exact: true })).toBeVisible();
    await expect(page.getByText(/enviado/i)).toHaveCount(0);

    const overflowClaro = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflowClaro).toBe(false);

    const axeClaro = await new AxeBuilder({ page }).analyze();
    expect(
      axeClaro.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);

    await page.getByRole("button", { name: /Tema/i }).click();
    const axeEscuro = await new AxeBuilder({ page }).analyze();
    expect(
      axeEscuro.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);
  });
});
