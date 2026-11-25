import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("Dashboards desktop 1280 px", () => {
  test("Início e /dashboards (Financeiro, Comercial, Administrativo), troca de tema e Axe claro/escuro", async ({
    page,
  }) => {
    const finMock = {
      categorias: ["2026-10", "2026-11"],
      series: [
        { nome: "Previsto (centavos)", dados: ["500000", "500000"] },
        { nome: "Atrasado (centavos)", dados: ["60000", "60000"] },
      ],
      total: {
        previsto_centavos: "1000000",
        recebido_centavos: "880000",
        atrasado_centavos: "120000",
        despesas_centavos: "150000",
        repasses_pendentes_centavos: "200000",
        saldo_razao_centavos: "730000",
        cobrancas_total: 10,
        cobrancas_pagas: 8,
        cobrancas_no_prazo: 7,
        cobrancas_atrasadas: 2,
        inadimplencia_pb: 1200,
        adimplencia_pb: 8800,
        pontualidade_pb: 7000,
      },
      periodo: { tipo: "mes", inicio: "2026-11-01", fim: "2026-11-30" },
    };

    const comMock = {
      categorias: ["novo", "contato", "visita", "proposta", "negociacao", "ganho", "perdido"],
      series: [{ nome: "Leads por etapa", dados: [4, 3, 2, 1, 1, 2, 1] }],
      total: {
        leads_total: 14,
        leads_ativos: 11,
        leads_ganhos: 2,
        leads_perdidos: 1,
        sla_cumprido: 11,
        sla_estourado: 3,
        followups_pendentes: 5,
        taxa_conversao_pb: 1428,
        sla_cumprido_pb: 7857,
      },
      periodo: { tipo: "mes", inicio: "2026-11-01", fim: "2026-11-30" },
    };

    const admMock = {
      categorias: ["Locados", "Disponíveis", "Pendentes"],
      series: [{ nome: "Imóveis", dados: [18, 6, 1] }],
      total: {
        imoveis_total: 24,
        imoveis_locados: 18,
        imoveis_disponiveis: 6,
        imoveis_pendentes: 1,
        pessoas_pendentes: 2,
        taxa_ocupacao_pb: 7500,
        contratos_ativos: 18,
        contratos_a_vencer_60d: 3,
        manutencoes_abertas: 4,
        manutencoes_recorrentes: 1,
        vistorias_abertas: 2,
        seguros_a_vencer_30d: 2,
      },
      periodo: { tipo: "mes", inicio: "2026-11-01", fim: "2026-11-30" },
    };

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
            modulos: [
              "nucleo",
              "indicadores",
              "comercial",
              "contratos",
              "financeiro",
              "operacoes",
              "avisos",
              "ajuda",
            ],
            permissoes: {},
            csrf: "csrf-e2e-dash",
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
      if (url.includes("/indicadores/inicio")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            perfil: "gestor",
            series: finMock.series,
            categorias: finMock.categorias,
            total: {
              financeiro: finMock.total,
              comercial: comMock.total,
              administrativo: admMock.total,
            },
            atividade_recente: [
              {
                id: "90",
                acao: "criar",
                entidade: "cobrancas",
                entidade_id: "12",
                criado_em: "2026-11-19T12:00:00.000Z",
              },
            ],
            periodo: finMock.periodo,
          }),
        });
        return;
      }
      if (url.includes("/indicadores/financeiro")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(finMock),
        });
        return;
      }
      if (url.includes("/indicadores/comercial")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(comMock),
        });
        return;
      }
      if (url.includes("/indicadores/administrativo")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(admMock),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: "application/json", body: '{"dados":[]}' });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Bem-vindo, Maria Gestora/i })).toBeVisible();
    await expect(page.locator("svg.recharts-surface").first()).toBeVisible();

    const corClaro = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--s1").trim(),
    );

    await page.goto("/dashboards");
    await expect(page.getByRole("heading", { name: "Dashboards" })).toBeVisible();
    await expect(page.getByText(/Composição Financeira do Período/i)).toBeVisible();
    await page
      .getByRole("button", { name: /Ver tabela equivalente/i })
      .first()
      .click();
    await expect(page.getByText("R$ 5.000,00").first()).toBeVisible();

    await page.getByRole("tab", { name: "Comercial" }).click();
    await expect(page.getByText(/Funil de Leads por Etapa/i)).toBeVisible();

    await page.getByRole("tab", { name: "Administrativo" }).click();
    await expect(page.getByText(/Carteira de Imóveis/i)).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    const axeClaro = await new AxeBuilder({ page }).analyze();
    expect(
      axeClaro.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);

    await page.getByRole("button", { name: /Tema/i }).click();
    const corEscuro = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--s1").trim(),
    );
    expect(corEscuro).not.toBe(corClaro);

    const axeEscuro = await new AxeBuilder({ page }).analyze();
    expect(
      axeEscuro.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);
  });

  test("com fin/adm desligados: URL direta retorna Página não encontrada e dashboards não exibem card financeiro", async ({
    page,
  }) => {
    const comMock = {
      categorias: ["novo", "contato", "visita", "proposta", "negociacao", "ganho", "perdido"],
      series: [{ nome: "Leads por etapa", dados: [4, 3, 2, 1, 1, 2, 1] }],
      total: {
        leads_total: 14,
        leads_ativos: 11,
        leads_ganhos: 2,
        leads_perdidos: 1,
        sla_cumprido: 11,
        sla_estourado: 3,
        followups_pendentes: 5,
        taxa_conversao_pb: 1428,
        sla_cumprido_pb: 7857,
      },
      periodo: { tipo: "mes", inicio: "2026-11-01", fim: "2026-11-30" },
    };

    const admMock = {
      categorias: ["Locados", "Disponíveis", "Pendentes"],
      series: [{ nome: "Imóveis", dados: [18, 6, 1] }],
      total: {
        imoveis_total: 24,
        imoveis_locados: 18,
        imoveis_disponiveis: 6,
        imoveis_pendentes: 1,
        pessoas_pendentes: 2,
        taxa_ocupacao_pb: 7500,
        contratos_ativos: 0,
        contratos_a_vencer_60d: 0,
        manutencoes_abertas: 0,
        manutencoes_recorrentes: 0,
        vistorias_abertas: 0,
        seguros_a_vencer_30d: 0,
      },
      periodo: { tipo: "mes", inicio: "2026-11-01", fim: "2026-11-30" },
    };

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
            modulos: [
              "nucleo",
              "cadastros",
              "placas",
              "comercial",
              "produtividade",
              "negocios",
              "indicadores",
              "avisos",
            ],
            permissoes: {},
            csrf: "csrf-e2e-desat",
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
      if (url.includes("/indicadores/inicio")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            perfil: "gestor",
            series: comMock.series,
            categorias: comMock.categorias,
            total: { comercial: comMock.total, administrativo: admMock.total },
            atividade_recente: [],
            periodo: comMock.periodo,
          }),
        });
        return;
      }
      if (url.includes("/indicadores/comercial")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(comMock),
        });
        return;
      }
      if (url.includes("/indicadores/administrativo")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(admMock),
        });
        return;
      }
      await route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: /Principal/i });
    await expect(nav.getByRole("menuitem", { name: "Financeiro" })).toHaveCount(0);
    await expect(nav.getByRole("menuitem", { name: "Contratos" })).toHaveCount(0);
    await expect(nav.getByRole("menuitem", { name: "Operações" })).toHaveCount(0);
    await expect(nav.getByRole("menuitem", { name: "Ajuda" })).toHaveCount(0);
    await expect(page.getByText(/Recebido no período/i)).toHaveCount(0);
    await expect(page.getByText(/Funil de Leads por Etapa/i)).toBeVisible();

    await page.goto("/dashboards");
    await expect(page.getByRole("tab", { name: "Financeiro" })).toHaveCount(0);
    await expect(page.getByRole("tab", { name: "Comercial" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Carteira de Imóveis" })).toBeVisible();

    for (const rota of ["/financeiro", "/contratos", "/operacoes", "/conciliacao", "/ajuda"]) {
      await page.goto(rota);
      await expect(page.getByText("Página não encontrada")).toBeVisible();
    }
  });
});
