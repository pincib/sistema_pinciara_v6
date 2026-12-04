import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("Produtividade desktop 1280 px", () => {
  test("kanban, agenda e Axe claro/escuro", async ({ page }) => {
    const hoje = new Date().toISOString().slice(0, 10);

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
            modulos: ["nucleo", "produtividade", "avisos", "ajuda"],
            permissoes: {},
            csrf: "csrf-e2e-prod",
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
      if (url.endsWith("/kanban/quadros")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ dados: [{ id: 1, nome: "Tarefas Diárias", tipo: "tarefas" }] }),
        });
        return;
      }
      if (url.endsWith("/kanban/quadros/1")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            id: 1,
            nome: "Tarefas Diárias",
            tipo: "tarefas",
            imovel_id: null,
            colunas: [
              {
                id: 10,
                quadro_id: 1,
                nome: "A fazer",
                posicao: "1000",
                regra: null,
                cards: [
                  {
                    id: 55,
                    quadro_id: 1,
                    coluna_id: 10,
                    titulo: "Conferir chaves AP00010",
                    descricao: null,
                    responsavel_id: 1,
                    prazo: hoje,
                    prioridade: "alta",
                    imovel_id: null,
                    lead_id: null,
                    motivo_perda: null,
                    posicao: "1000",
                    versao: 1,
                    checklist: [],
                  },
                ],
              },
            ],
          }),
        });
        return;
      }
      if (url.includes("/agenda/eventos")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            dados: [
              {
                id: 91,
                usuario_id: 1,
                titulo: "Vistoria AP00010",
                descricao: null,
                inicio: `${hoje}T10:00:00.000Z`,
                fim: `${hoje}T11:00:00.000Z`,
                dia_inteiro: false,
                visibilidade: "equipe",
                visivel_perfis: ["gestor"],
                participante_ids: [],
                imovel_id: 1,
                lead_id: null,
                regra_recorrencia: null,
                recorrencia_n: null,
                serie_id: null,
                origem: "manual",
              },
            ],
            total: 1,
          }),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: "application/json", body: '{"dados":[]}' });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/produtividade");
    await expect(page.getByRole("heading", { name: "Produtividade" })).toBeVisible();
    await expect(page.getByText("Conferir chaves AP00010").first()).toBeVisible();
    await expect(page.getByRole("tab", { name: /Notas em blocos/i })).toHaveCount(0);
    await expect(page.getByRole("tab", { name: /Tabelas livres/i })).toHaveCount(0);

    await page.getByRole("tab", { name: "Agenda" }).click();
    await expect(page.getByText("Vistoria AP00010")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    const axeClaro = await new AxeBuilder({ page }).analyze();
    expect(
      axeClaro.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);

    await page.getByRole("button", { name: /Tema/i }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
    const axeEscuro = await new AxeBuilder({ page }).analyze();
    expect(
      axeEscuro.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);
  });
});
