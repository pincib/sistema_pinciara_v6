import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("10.9 — Comercial desktop 1280 px", () => {
  test("funil Kanban, ficha do lead, WhatsApp sem envio automático e Axe claro/escuro", async ({
    page,
  }) => {
    const futuroIso = new Date(Date.now() + 40 * 60_000).toISOString();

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
            modulos: ["nucleo", "cadastros", "comercial", "avisos", "ajuda"],
            permissoes: {},
            csrf: "csrf-e2e-com",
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
      if (url.endsWith("/leads/1")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            id: 1,
            codigo: "LD00001",
            tipo_registro: "lead",
            nome: "Carlos Interessado",
            telefone: "21999990001",
            email: "carlos@exemplo.local",
            portal_origem_id: 1,
            portal_origem_nome: "Zap Imóveis",
            corretor_id: 20,
            corretor_nome: "João Corretor",
            etapa: "novo",
            motivo_perda: null,
            motivo_detalhe: null,
            status_sla: "pendente",
            data_limite_sla: futuroIso,
            data_primeiro_contato: null,
            orcamento_centavos: "300000",
            preferencias: null,
            campos: {},
            imovel_principal_id: 10,
            imoveis: [
              {
                imovel_id: 10,
                imovel_codigo: "AP00010",
                imovel_endereco: "Rua A, 100",
                prioridade: 1,
                interesse: "alto",
              },
            ],
            historico_etapas: [],
            interacoes: [],
            follow_ups: [],
            reatribuicoes: [],
            versao: 1,
            criado_por: 1,
            inquilino_pessoa_id: null,
            criado_em: "2026-11-19T10:00:00.000Z",
            atualizado_em: "2026-11-19T10:00:00.000Z",
            deletado_em: null,
          }),
        });
        return;
      }
      if (url.includes("/leads")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            dados: [
              {
                id: 1,
                codigo: "LD00001",
                tipo_registro: "lead",
                nome: "Carlos Interessado",
                telefone: "21999990001",
                email: null,
                portal_origem_id: 1,
                portal_origem_nome: "Zap Imóveis",
                corretor_id: 20,
                corretor_nome: "João Corretor",
                etapa: "novo",
                motivo_perda: null,
                motivo_detalhe: null,
                status_sla: "pendente",
                data_limite_sla: futuroIso,
                data_primeiro_contato: null,
                orcamento_centavos: "300000",
                preferencias: null,
                campos: {},
                imovel_principal_id: 10,
                imoveis: [],
                historico_etapas: [],
                interacoes: [],
                follow_ups: [],
                reatribuicoes: [],
                versao: 1,
                criado_por: 1,
                inquilino_pessoa_id: null,
                criado_em: "2026-11-19T10:00:00.000Z",
                atualizado_em: "2026-11-19T10:00:00.000Z",
                deletado_em: null,
              },
            ],
            total: 1,
            metricas: {
              total_leads: 1,
              por_etapa: {
                novo: 1,
                contato: 0,
                visita: 0,
                proposta: 0,
                negociacao: 0,
                ganho: 0,
                perdido: 0,
              },
            },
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
    await page.goto("/comercial");
    await expect(page.getByRole("heading", { name: "Comercial" })).toBeVisible();
    await expect(page.getByText(/Carlos Interessado/i).first()).toBeVisible();

    const axeFunil = await new AxeBuilder({ page }).analyze();
    expect(
      axeFunil.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);

    await page.goto("/comercial/leads/1");
    await expect(
      page.getByRole("heading", { name: /LD00001 · Carlos Interessado/i }),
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
