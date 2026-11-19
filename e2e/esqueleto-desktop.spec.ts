import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("Esqueleto desktop 1280 px", () => {
  test("renderiza sem rolagem horizontal, respeita prefers-color-scheme, alterna tema e passa no axe", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");

    await expect(page.getByRole("heading", { name: /Plataforma Pinciara v6/i })).toBeVisible();

    const semRolagemHorizontal = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(semRolagemHorizontal).toBe(true);

    // Sem escolha salva: data-theme indefinido; fundo acompanha tema escuro do sistema (#001233)
    const fundoEscuro = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(fundoEscuro).toBe("rgb(0, 18, 51)");

    const axeEscuro = await new AxeBuilder({ page }).analyze();
    expect(
      axeEscuro.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);

    // Alternar para claro
    await page.getByRole("button", { name: /tema/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    const fundoClaro = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(fundoClaro).toBe("rgb(255, 255, 255)");

    const axeClaro = await new AxeBuilder({ page }).analyze();
    expect(
      axeClaro.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);
  });

  test("vitrine /design renderiza nos dois temas sem rolagem horizontal e passa no axe", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/design");

    await expect(
      page.getByRole("heading", { name: /Sistema de Design — Plataforma Pinciara/i }),
    ).toBeVisible();

    const semRolagemHorizontalClaro = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(semRolagemHorizontalClaro).toBe(true);

    const axeDesignClaro = await new AxeBuilder({ page }).analyze();
    expect(
      axeDesignClaro.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);

    await page.getByRole("button", { name: /tema/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    const axeDesignEscuro = await new AxeBuilder({ page }).analyze();
    expect(
      axeDesignEscuro.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);
  });

  test("shell /design/shell renderiza sem rolagem horizontal em 1280px, abre Ctrl+K, sino e passa no axe claro/escuro", async ({
    page,
  }) => {
    await page.route("**/api/v1/avisos/contador", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: '{"nao_lidos":2}',
      });
    });
    await page.route("**/api/v1/avisos?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          dados: [
            {
              id: 1,
              tipo: "vencimento",
              mensagem: "Contrato CT00010 próximo do reajuste",
              link: "/contratos",
              lido_em: null,
              criado_em: "2026-11-18T10:00:00.000Z",
            },
          ],
          nao_lidos: 2,
          total: 1,
        }),
      });
    });
    await page.route("**/api/v1/busca?*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          dados: [
            {
              entidade: "pessoa",
              id: 7,
              codigo: "PE00007",
              titulo: "Carlos Silva",
              subtitulo: "Proprietário",
              documentoMascarado: "***.456.789-**",
              rota: "/cadastros/pessoas/7",
            },
          ],
          total: 1,
        }),
      });
    });

    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/design/shell");

    await expect(page.getByRole("heading", { name: /Shell de Navegação Desktop/i })).toBeVisible();

    const semRolagemHorizontal = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(semRolagemHorizontal).toBe(true);

    const axeClaro = await new AxeBuilder({ page }).analyze();
    expect(
      axeClaro.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);

    await page.getByRole("button", { name: /tema/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    const axeEscuro = await new AxeBuilder({ page }).analyze();
    expect(
      axeEscuro.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);

    await page.keyboard.press("Control+k");
    const buscaInput = page.getByRole("searchbox");
    await expect(buscaInput).toBeFocused();
    await buscaInput.fill("Carlos");
    await expect(page.getByText("***.456.789-**")).toBeVisible();
  });
});
