import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("10.4 — Cadastros desktop 1280 px", () => {
  test("cria imóvel com proprietário inline 100%, navega na ficha hub e passa no axe claro/escuro", async ({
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
            modulos: ["nucleo", "cadastros", "placas", "contratos", "avisos", "ajuda"],
            permissoes: {},
            csrf: "csrf-e2e-cad",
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
      if (url.endsWith("/imoveis/101/historico-codigo")) {
        await route.fulfill({ status: 200, contentType: "application/json", body: '{"dados":[]}' });
        return;
      }
      if (url.endsWith("/imoveis/101")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            id: 101,
            codigo: "AP00101",
            tipo_imovel: "apartamento",
            edificio_id: null,
            logradouro: "Rua Gavião Peixoto",
            numero: "200",
            complemento: null,
            bairro: "Icaraí",
            cidade: "Niterói",
            estado: "RJ",
            cep: "24230101",
            pretensao: "locacao",
            finalidade: "residencial",
            locado: false,
            local_chaves: "Portaria",
            iptu_inscricao: null,
            funesbom_inscricao: null,
            observacoes: null,
            condicoes_comerciais: null,
            pendente: true,
            ativo: true,
            inativado_em: null,
            campos: {},
            versao: 1,
            criado_em: "2026-11-18T12:00:00.000Z",
            atualizado_em: "2026-11-18T12:00:00.000Z",
            deletado_em: null,
            detalhes: {
              metragem_m2: null,
              salas: null,
              quartos: null,
              banheiros: null,
              lavabos: null,
              infraestrutura: {},
              servicos: {},
              lazer: {},
              social: {},
              intima: {},
            },
            tipos_piso_ids: [],
            codigos_anteriores: [],
            proprietarios: [
              {
                pessoa_id: 50,
                codigo: "PO00050",
                nome: "Helena Rocha",
                cota_pb: 10000,
                ativo: true,
              },
            ],
          }),
        });
        return;
      }
      if (url.endsWith("/imoveis") && method === "POST") {
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({ id: 101, codigo: "AP00101", proprietarios: [] }),
        });
        return;
      }
      if (url.includes("/imoveis")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            dados: [],
            total: 0,
            resumo: { total: 0, locados: 0, disponiveis: 0, pendentes: 0 },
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
    await page.goto("/cadastros/imoveis");

    await expect(page.getByRole("heading", { name: /^Imóveis$/i })).toBeVisible();
    await page.getByRole("button", { name: /Novo imóvel/i }).click();
    await expect(page.getByRole("heading", { name: /Novo imóvel/i })).toBeVisible();

    await page.getByLabel(/Local das chaves/i).fill("Portaria");
    await page.getByLabel(/^CEP/i).fill("24230101");
    await page.getByLabel(/^Logradouro/i).fill("Rua Gavião Peixoto");
    await page.getByLabel(/^Número/i).fill("200");
    await page.getByRole("button", { name: /Cadastrar novo proprietário inline/i }).click();
    await page.getByLabel(/Nome do proprietário inline/i).fill("Helena Rocha");
    await page.getByLabel(/Salvar como pendente/i).check();

    await page.getByRole("button", { name: /Salvar imóvel/i }).click();
    await expect(page.getByRole("heading", { name: /AP00101/i })).toBeVisible();
    await expect(page.getByText("Helena Rocha")).toBeVisible();

    // Módulo financeiro desligado -> aba Cobranças exibe aviso Desligado
    await page.getByRole("tab", { name: /Cobranças/i }).click();
    await expect(page.getByText(/Módulo financeiro desligado/i)).toBeVisible();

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
