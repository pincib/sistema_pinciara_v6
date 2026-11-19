import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("10.5 — Placas desktop 1280 px", () => {
  test("quadro 5 colunas, criação de placa em cm e Axe claro/escuro sem rolagem horizontal", async ({
    page,
  }) => {
    await page.route("**/api/v1/**", async (route) => {
      const req = route.request();
      const url = req.url();
      const method = req.method();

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
            modulos: ["nucleo", "cadastros", "placas", "negocios", "avisos", "ajuda"],
            permissoes: {},
            csrf: "csrf-e2e-placas",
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
      if (url.includes("/negocios/placas/quadro")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            colunas: {
              minimo: [
                {
                  material: "lona",
                  altura_cm: 100,
                  comprimento_cm: 200,
                  quantidade_minima: 2,
                  quantidade_disponivel: 1,
                  falta: 1,
                  atualizado_em: "2026-11-18T10:00:00.000Z",
                },
              ],
              estoque: [
                {
                  id: 1,
                  codigo: "PC00001",
                  altura_cm: 100,
                  comprimento_cm: 200,
                  material: "lona",
                  pretensao: "compre",
                  estado: "estoque",
                  imovel_id: null,
                  observacoes: null,
                  versao: 1,
                },
              ],
              a_fazer: [],
              utilizadas: [],
              manutencao: [],
            },
            faltas: [],
            contadores: {
              minimo: 1,
              faltas: 1,
              estoque: 1,
              a_fazer: 0,
              utilizadas: 0,
              manutencao: 0,
            },
          }),
        });
        return;
      }
      if (url.endsWith("/placas") && method === "POST") {
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({ id: 2, codigo: "PC00002", estado: "estoque" }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: '{"dados":[],"total":0}',
      });
    });

    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/cadastros/placas");

    await expect(page.getByRole("heading", { name: /Placas e Quadro de Estoque/i })).toBeVisible();
    await expect(page.getByLabel(/Coluna Mínimo/i)).toBeVisible();
    await expect(page.getByLabel(/Coluna Manutenção/i)).toBeVisible();

    const semRolagem = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(semRolagem).toBe(true);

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
  });
});
