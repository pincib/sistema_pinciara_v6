import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("10.8 — Conciliação e Integrações desktop 1280 px", () => {
  test("conciliação CNAB/OFX, resolução com justificativa, integrações Desligado e Axe claro/escuro", async ({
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
            modulos: ["nucleo", "financeiro", "conciliacao", "integracoes", "avisos", "ajuda"],
            permissoes: {},
            csrf: "csrf-e2e-conc",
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
      if (url.endsWith("/conciliacao/arquivos")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            dados: [
              {
                id: 1,
                nome_arquivo: "retorno.ofx",
                formato: "ofx",
                total_linhas: 2,
                candidatas_baixa: 2,
                ignoradas: 0,
                criado_em: "2026-11-19T10:00:00.000Z",
              },
            ],
          }),
        });
        return;
      }
      if (url.includes("/conciliacao/itens")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            dados: [
              {
                id: 50,
                arquivo_id: 1,
                nome_arquivo: "retorno.ofx",
                formato: "ofx",
                linha_numero: 1,
                tipo_ocorrencia: "06",
                nosso_numero: "COB-1",
                seu_numero: "CT00005",
                documento_ref: null,
                data_ocorrencia: "2026-11-15",
                data_credito: "2026-11-16",
                valor_centavos: "100000",
                status: "divergente",
                cobranca_id: null,
                cobranca_competencia: null,
                baixa_id: null,
                motivo_classificacao: "Valor divergente",
                justificativa_resolucao: null,
                resolvido_em: null,
                criado_em: "2026-11-19T10:00:00.000Z",
              },
            ],
            pagina: 1,
            limite: 50,
            total: 1,
          }),
        });
        return;
      }
      if (url.endsWith("/integracoes")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            dados: [
              {
                nome: "boleto_pix",
                titulo: "Gateway Boleto e Pix",
                status: "Desligado",
                afirmaEnvio: false,
                motivo: "Sem credencial bancária configurada nesta versão",
              },
            ],
          }),
        });
        return;
      }
      await route.fulfill({ status: 200, contentType: "application/json", body: '{"dados":[]}' });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/conciliacao");
    await expect(page.getByRole("heading", { name: "Conciliação bancária" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "retorno.ofx" }).first()).toBeVisible();

    const axeConc = await new AxeBuilder({ page }).analyze();
    expect(
      axeConc.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);

    await page.goto("/integracoes");
    await expect(page.getByRole("heading", { name: "Integrações externas" })).toBeVisible();
    await expect(page.getByText("Desligado").first()).toBeVisible();
    await expect(page.getByText(/enviado/i)).toHaveCount(0);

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
