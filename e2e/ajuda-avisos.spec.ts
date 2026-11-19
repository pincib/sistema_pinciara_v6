import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("10.14 — Ajuda e Avisos desktop 1280 px", () => {
  test("Guia do contrato ao repasse, página de avisos com sino, ajuda recolhível e Axe claro/escuro", async ({
    page,
  }) => {
    await page.route("**/api/v1/**", async (route) => {
      const url = route.request().url();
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
            modulos: ["nucleo", "contratos", "financeiro", "ajuda", "avisos"],
            permissoes: {},
            csrf: "csrf-e2e-ajuda",
          }),
        });
        return;
      }
      if (url.includes("/avisos/contador")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: '{"nao_lidos":2}',
        });
        return;
      }
      if (url.endsWith("/avisos/preferencias")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ usuario_id: 1, sino: true, atualizado_em: null }),
        });
        return;
      }
      if (url.includes("/avisos")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            dados: [
              {
                id: 11,
                tipo: "vencimento_contrato",
                mensagem: "Contrato CT00010 vence em 5 dias",
                link: "/contratos/10",
                lido_em: null,
                criado_em: "2026-11-19T09:00:00.000Z",
                origem_chave: "ct:10",
              },
            ],
            nao_lidos: 2,
            pagina: 1,
            limite: 50,
            total: 1,
          }),
        });
        return;
      }
      if (url.endsWith("/ajuda/guia")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            blocos: [
              {
                bloco: "contrato",
                titulo: "1. Contrato de Locação e Garantias",
                resumo: "O contrato vincula imóvel ativo e inquilinos somando 100%.",
                detalhes: ["Valores em centavos."],
                visto: false,
                visto_em: null,
              },
            ],
            glossario: [
              {
                termo: "caucao",
                titulo: "Caução",
                definicao: "Modalidade de garantia; devolução e correção: regra a definir.",
              },
            ],
            exemplo_numerico: {
              entradas: {
                aluguel_mensal_centavos: "1000000",
                inicio_contrato: "2026-11-16",
                fim_contrato: "2027-11-15",
                competencia: "2026-11",
                condominio_nao_repassavel_centavos: "60000",
                taxa_adm_pb: 1000,
                vencimento: "2026-11-20",
                data_pagamento: "2026-11-25",
              },
              cobranca: {
                dias_vigencia: 15,
                dias_mes: 30,
                aluguel_pro_rata_centavos: "500000",
                aluguel_pro_rata_formatado: "R$ 5.000,00",
                condominio_centavos: "60000",
                valor_nominal_centavos: "560000",
                valor_nominal_formatado: "R$ 5.600,00",
              },
              baixa: {
                dias_atraso: 5,
                multa_centavos: "11200",
                multa_formatada: "R$ 112,00",
                juros_centavos: "933",
                juros_formatado: "R$ 9,33",
                total_pago_centavos: "572133",
                total_pago_formatado: "R$ 5.721,33",
              },
              repasse: {
                base_total_centavos: "512133",
                base_total_formatada: "R$ 5.121,33",
                taxa_adm_total_centavos: "50000",
                taxa_adm_total_formatada: "R$ 500,00",
                parcelas: [
                  {
                    pessoa_id: 1,
                    nome: "Proprietário PF (60%)",
                    tipo_pessoa: "PF",
                    cota_pb: 6000,
                    base_centavos: "307280",
                    base_formatada: "R$ 3.072,80",
                    taxa_adm_centavos: "30000",
                    taxa_adm_formatada: "R$ 300,00",
                    irrf_centavos: "4120",
                    irrf_formatado: "R$ 41,20",
                    liquido_centavos: "273160",
                    liquido_formatado: "R$ 2.731,60",
                  },
                ],
              },
            },
          }),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: "application/json", body: '{"dados":[]}' });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/ajuda");
    await expect(
      page.getByRole("heading", { name: /Guia: do contrato ao repasse/i }),
    ).toBeVisible();
    await expect(page.getByText(/R\$ 5\.721,33/)).toBeVisible();
    await expect(page.getByRole("button", { name: /2 não lidos/i })).toBeVisible();

    const overflowAjuda = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflowAjuda).toBe(false);

    const axeAjudaClaro = await new AxeBuilder({ page }).analyze();
    expect(
      axeAjudaClaro.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);

    await page.goto("/avisos");
    await expect(page.getByRole("heading", { name: "Avisos" })).toBeVisible();
    await expect(page.getByText("Contrato CT00010 vence em 5 dias")).toBeVisible();

    await page.getByRole("button", { name: /Tema/i }).click();
    const axeEscuro = await new AxeBuilder({ page }).analyze();
    expect(
      axeEscuro.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);
  });
});
