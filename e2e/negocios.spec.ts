import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("10.12 — Negócios desktop 1280 px", () => {
  test("atualização bimestral 4 colunas, confirmação retirado, WhatsApp proprietário, placas e Axe claro/escuro", async ({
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
            modulos: ["nucleo", "negocios", "placas", "avisos", "ajuda"],
            permissoes: {},
            csrf: "csrf-e2e-neg",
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
      if (url.endsWith("/negocios/atualizacao/quadro")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ciclo: {
              id: 5,
              inicio: "2026-10-01",
              duracao_dias: 60,
              fim_previsto: "2026-11-30",
              estado: "aberto",
              dias_restantes: 11,
              vencido: false,
              encerrado_em: null,
              criado_em: "2026-10-01T10:00:00.000Z",
            },
            colunas: {
              atualizar: [
                {
                  id: 101,
                  ciclo_id: 5,
                  proprietario_pessoa_id: 41,
                  proprietario_codigo: "PR00041",
                  proprietario_nome: "Carlos Silva",
                  proprietario_telefone: "21999990001",
                  coluna: "atualizar",
                  ultimo_contato_em: null,
                  ultimo_atualizado_em: null,
                  versao: 2,
                  total_imoveis_ativos: 2,
                  imoveis_inativos: [
                    { id: 88, codigo: "IM00088", logradouro: "Rua Gavião", numero: "50" },
                  ],
                },
              ],
              contatado: [],
              atualizado: [
                {
                  id: 103,
                  ciclo_id: 5,
                  proprietario_pessoa_id: 43,
                  proprietario_codigo: "PR00043",
                  proprietario_nome: "João Costa",
                  proprietario_telefone: "21988887777",
                  coluna: "atualizado",
                  ultimo_contato_em: "2026-11-05T10:00:00.000Z",
                  ultimo_atualizado_em: "2026-11-06T11:00:00.000Z",
                  versao: 1,
                  total_imoveis_ativos: 1,
                  imoveis_inativos: [],
                },
              ],
              retirado: [],
            },
            contadores: { atualizar: 1, contatado: 0, atualizado: 1, retirado: 0 },
            progresso: { concluidos: 1, total: 3, percentual_pb: 3333 },
          }),
        });
        return;
      }
      if (url.endsWith("/negocios/modelos/atualizacao-bimestral")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            id: 2,
            chave: "atualizacao_bimestral",
            titulo: "Atualização bimestral",
            texto_original: "Olá {{nome}}, confirma?",
            texto: "Olá {{nome}}, tudo bem?",
            versao: 1,
            atualizado_em: "2026-11-01T10:00:00.000Z",
          }),
        });
        return;
      }
      if (url.includes("/negocios/atualizacao/proprietarios/41/whatsapp")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            proprietario_pessoa_id: 41,
            ddi_aplicado: "55",
            ddd_aplicado: null,
            telefone_wa: "5521999990001",
            mensagem: "Olá Carlos Silva, tudo bem?",
            url: "https://wa.me/5521999990001?text=Ola",
          }),
        });
        return;
      }
      if (url.endsWith("/placas/quadro")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            colunas: { minimo: [], estoque: [], a_fazer: [], utilizadas: [], manutencao: [] },
            contadores: {
              minimo: 0,
              faltas: 0,
              estoque: 0,
              a_fazer: 0,
              utilizadas: 0,
              manutencao: 0,
            },
          }),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: "application/json", body: '{"dados":[]}' });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/negocios");
    await expect(page.getByRole("heading", { name: "Negócios" })).toBeVisible();
    await expect(page.getByText(/1 de 3 atualizados \(33,33%\)/i)).toBeVisible();
    await expect(page.getByText("Carlos Silva").first()).toBeVisible();

    await page.getByLabel(/Mover cartão Carlos Silva/i).selectOption("retirado");
    const modal = page.getByRole("dialog", { name: /Confirmar retirada/i });
    await expect(modal).toBeVisible();
    await expect(modal.getByText(/2 imóvel\(is\) ativo\(s\)/i)).toBeVisible();
    await modal.getByRole("button", { name: "Cancelar" }).click();

    await page.getByRole("button", { name: /Proprietário Carlos Silva/i }).click();
    const drawer = page.getByRole("dialog");
    await expect(drawer.getByText("IM00088")).toBeVisible();
    await drawer.getByRole("button", { name: /Gerar link WhatsApp/i }).click();
    await expect(drawer.getByRole("link", { name: /Abrir WhatsApp/i })).toHaveAttribute(
      "href",
      /https:\/\/wa\.me\/5521999990001/,
    );
    await drawer.getByRole("button", { name: "Fechar" }).click();

    await page.getByRole("tab", { name: /Quadro de placas/i }).click();
    await expect(
      page.getByRole("region", { name: /Quadro de 5 colunas de placas/i }),
    ).toBeVisible();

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
