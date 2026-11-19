import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("10.11 — Produtividade desktop 1280 px", () => {
  test("kanban, agenda, notas Tiptap, tabelas livres e Axe claro/escuro", async ({ page }) => {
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
      if (url.endsWith("/tabelas-livres/3/linhas")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            dados: [{ id: 1, tabela_id: 3, dados: { item: "Chave reserva" }, versao: 1 }],
          }),
        });
        return;
      }
      if (url.endsWith("/tabelas-livres/3")) {
        const col = { id: "item", nome: "Item", tipo: "texto", opcoes: [], ativa: true };
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            id: 3,
            nome: "Entrega de chaves",
            esquema: [col],
            colunas_ativas: [col],
            colunas_removidas: [],
            imovel_id: null,
          }),
        });
        return;
      }
      if (url.endsWith("/tabelas-livres")) {
        const col = { id: "item", nome: "Item", tipo: "texto", opcoes: [], ativa: true };
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            dados: [
              {
                id: 3,
                nome: "Entrega de chaves",
                esquema: [col],
                colunas_ativas: [col],
                colunas_removidas: [],
                imovel_id: null,
              },
            ],
          }),
        });
        return;
      }
      if (url.includes("/notas")) {
        const nota = {
          id: 7,
          parent_id: null,
          titulo: "Manual Interno",
          conteudo: {
            type: "doc",
            content: [{ type: "paragraph", content: [{ type: "text", text: "Passo 1" }] }],
          },
          favorita: false,
          estado: "ativa",
          imovel_id: null,
          versao: 1,
          posicao: "1000",
        };
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ dados: [nota], arvore: [{ ...nota, filhos: [] }] }),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: "application/json", body: '{"dados":[]}' });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/produtividade");
    await expect(page.getByRole("heading", { name: "Produtividade" })).toBeVisible();
    await expect(page.getByText("Conferir chaves AP00010").first()).toBeVisible();

    await page.getByRole("tab", { name: /Notas em blocos/i }).click();
    await page.getByRole("treeitem", { name: "Manual Interno" }).click();
    await expect(page.getByLabel("Título da página")).toHaveValue("Manual Interno");

    await page.getByRole("tab", { name: "Agenda" }).click();
    await expect(page.getByText("Vistoria AP00010")).toBeVisible();

    await page.getByRole("tab", { name: /Tabelas livres/i }).click();
    await expect(page.getByLabel("Tabela livre", { exact: true })).toHaveValue("3");
    await expect(page.getByText("Chave reserva")).toBeVisible();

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
