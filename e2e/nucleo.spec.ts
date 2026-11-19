import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("10.3 — Núcleo desktop 1280 px", () => {
  test("login com erro genérico, troca obrigatória de senha e administração acessível nos 2 temas", async ({
    page,
  }) => {
    let autenticado = false;
    let precisaTrocar = true;

    await page.route("**/api/v1/**", async (route) => {
      const req = route.request();
      const url = req.url();
      const method = req.method();

      if (url.endsWith("/auth/sessao")) {
        if (!autenticado) {
          await route.fulfill({
            status: 401,
            contentType: "application/json",
            body: JSON.stringify({ erro: { codigo: "NAO_AUTENTICADO", mensagem: "Sem sessão" } }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            usuario: {
              id: 1,
              nome: "Maria Gestora",
              email: "gestor@pinciara.local",
              perfil: "gestor",
              trocar_senha: precisaTrocar,
            },
            modulos: [
              "nucleo",
              "cadastros",
              "placas",
              "comercial",
              "contratos",
              "financeiro",
              "operacoes",
              "produtividade",
              "negocios",
              "indicadores",
              "avisos",
              "ajuda",
            ],
            permissoes: {},
            csrf: "csrf-e2e",
          }),
        });
        return;
      }

      if (url.endsWith("/auth/login") && method === "POST") {
        const body = req.postDataJSON() as { senha?: string };
        if (body.senha === "errada") {
          await route.fulfill({
            status: 401,
            contentType: "application/json",
            body: JSON.stringify({
              erro: { codigo: "CREDENCIAIS_INVALIDAS", mensagem: "Usuário inativo no banco" },
            }),
          });
          return;
        }
        autenticado = true;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            usuario: {
              id: 1,
              nome: "Maria Gestora",
              email: "gestor@pinciara.local",
              perfil: "gestor",
              trocar_senha: precisaTrocar,
            },
            modulos: [
              "nucleo",
              "cadastros",
              "placas",
              "comercial",
              "contratos",
              "financeiro",
              "operacoes",
              "produtividade",
              "negocios",
              "indicadores",
              "avisos",
              "ajuda",
            ],
            permissoes: {},
            csrf: "csrf-e2e",
          }),
        });
        return;
      }

      if (url.endsWith("/auth/trocar-senha") && method === "POST") {
        precisaTrocar = false;
        await route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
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

      if (url.endsWith("/usuarios")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            dados: [
              {
                id: 1,
                nome: "Maria Gestora",
                email: "gestor@pinciara.local",
                telefone: null,
                perfil: "gestor",
                ativo: true,
                trocar_senha: false,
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

    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");

    await page.getByLabel(/E-mail/i).fill("gestor@pinciara.local");
    await page.getByLabel(/^Senha/i).fill("errada");
    await page.getByRole("button", { name: /Entrar/i }).click();

    await expect(page.getByText(/E-mail ou senha inválidos/i)).toBeVisible();
    await expect(page.getByText(/inativo/i)).toHaveCount(0);

    await page.getByLabel(/^Senha/i).fill("Temp1234!");
    await page.getByRole("button", { name: /Entrar/i }).click();
    await expect(page.getByRole("heading", { name: /Troca obrigatória de senha/i })).toBeVisible();

    await page.getByLabel(/Senha atual/i).fill("Temp1234!");
    await page.getByLabel(/^Nova senha/i).fill("NovaSenhaSegura1!");
    await page.getByLabel(/Confirmar nova senha/i).fill("NovaSenhaSegura1!");
    await page.getByRole("button", { name: /Salvar nova senha/i }).click();

    await expect(page.getByRole("heading", { name: /Bem-vindo, Maria Gestora/i })).toBeVisible();

    // Vai para /admin (Administração) diretamente ou via menu "Mais" em 1280px
    const menuAdmin = page.getByRole("menuitem", { name: "Administração" });
    if (!(await menuAdmin.isVisible())) {
      await page.getByRole("menuitem", { name: "Mais" }).click();
    }
    await menuAdmin.click();
    await expect(page.getByRole("heading", { name: /^Administração$/i })).toBeVisible();
    await expect(page.getByText("gestor@pinciara.local")).toBeVisible();

    const semRolagemAdmin = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(semRolagemAdmin).toBe(true);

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
