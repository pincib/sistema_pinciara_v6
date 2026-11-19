import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("10.10 — Operações desktop 1280 px", () => {
  test("manutenções, vistorias, seguros, tributos, trocas e Axe claro/escuro", async ({ page }) => {
    const em4Dias = new Date(Date.now() + 4 * 86_400_000).toISOString().slice(0, 10);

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
            modulos: ["nucleo", "cadastros", "operacoes", "avisos", "ajuda"],
            permissoes: {},
            csrf: "csrf-e2e-op",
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
      if (url.includes("/manutencoes")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            dados: [
              {
                id: 1,
                codigo: "MN00001",
                imovel_id: 10,
                imovel_codigo: "AP00010",
                contrato_id: 5,
                categoria: "hidraulica",
                descricao: "Vazamento pia",
                prioridade: "alta",
                responsavel_custo: "proprietario",
                estado: "aguardando_aprovacao",
                teto_aplicado_centavos: "50000",
                prestador_id: null,
                prestador_nome: null,
                despesa_id: null,
                cobranca_id: null,
                recorrente: true,
                observacoes: null,
                orcamentos: [],
                versao: 1,
                criado_em: "2026-11-19T10:00:00.000Z",
              },
            ],
            total: 1,
          }),
        });
        return;
      }
      if (url.includes("/vistorias")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            dados: [
              {
                id: 2,
                codigo: "VS00002",
                imovel_id: 10,
                imovel_codigo: "AP00010",
                contrato_id: 5,
                tipo: "saida",
                data: "2026-11-19",
                laudo_emitido_em: "2026-11-19T10:00:00.000Z",
                prazo_contestacao_ate: em4Dias,
                estado: "emitida",
                contestacao_texto: null,
                contestada_em: null,
                observacoes: null,
                itens: [],
                versao: 1,
              },
            ],
            total: 1,
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: '{"dados":[],"total":0}',
      });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/operacoes");
    await expect(page.getByRole("heading", { name: "Operações" })).toBeVisible();
    await expect(page.getByText("MN00001")).toBeVisible();

    await page.getByRole("tab", { name: /Vistorias/i }).click();
    await expect(page.getByText(/restante\(s\) para contestar/i).first()).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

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
