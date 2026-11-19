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
});
