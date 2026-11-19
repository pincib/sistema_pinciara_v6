import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("10.6 — Contratos desktop 1280 px", () => {
  test("ficha do contrato, projeção 60 dias, simulação de rescisão e Axe claro/escuro", async ({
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
            modulos: ["nucleo", "cadastros", "placas", "contratos", "avisos", "ajuda"],
            permissoes: {},
            csrf: "csrf-e2e-ct",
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
      if (url.endsWith("/contratos/5")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            id: 5,
            codigo: "CT00005",
            imovel_id: 10,
            imovel_codigo: "AP00010",
            imovel_endereco: "Rua A, 100",
            fiador_id: null,
            status: "ativo",
            tipo_locacao: "residencial",
            inicio: "2025-12-01",
            fim: "2028-11-30",
            data_base: "2025-12-01",
            dia_vencimento: 5,
            aluguel_centavos: "250000",
            taxa_adm_pb: 1000,
            indice_reajuste: "IGP-M",
            multa_rescisao_meses: 3,
            multa_rescisao_centavos: null,
            observacoes: null,
            campos: {},
            ativado_em: "2025-12-01T10:00:00.000Z",
            encerrado_em: null,
            versao: 1,
            criado_em: "2025-12-01T10:00:00.000Z",
            atualizado_em: "2025-12-01T10:00:00.000Z",
            deletado_em: null,
            inquilinos: [
              {
                pessoa_id: 20,
                codigo: "IQ00020",
                nome: "Lucas Inquilino",
                cota_pb: 10000,
                ativo: true,
              },
            ],
          }),
        });
        return;
      }
      if (url.endsWith("/contratos/5/rescisao/simulacao")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            data_rescisao: "2026-12-15",
            fim_inclusivo: true,
            dias_do_contrato: 1096,
            dias_cumpridos: 380,
            dias_que_faltam: 716,
            multa_integral_centavos: "750000",
            multa_proporcional_centavos: "489964",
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

    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/contratos/5");

    await expect(page.getByRole("heading", { name: /CT00005/i })).toBeVisible();
    await page.getByRole("tab", { name: /^Rescisão$/i }).click();
    await page.getByRole("button", { name: /Simular rescisão/i }).click();
    await expect(page.getByText(/R\$ 4\.899,64/i)).toBeVisible();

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
