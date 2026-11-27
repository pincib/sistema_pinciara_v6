import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
] as const;

const ROTAS_PRINCIPAIS: Array<{ nome: string; rota: string; publico?: boolean }> = [
  { nome: "login", rota: "/login", publico: true },
  { nome: "inicio", rota: "/" },
  { nome: "dashboards", rota: "/dashboards" },
  { nome: "imoveis", rota: "/cadastros/imoveis" },
  { nome: "imovel-novo", rota: "/cadastros/imoveis/novo" },
  { nome: "pessoas", rota: "/cadastros/pessoas" },
  { nome: "contratos", rota: "/contratos" },
  { nome: "financeiro", rota: "/financeiro" },
  { nome: "comercial", rota: "/comercial" },
  { nome: "operacoes", rota: "/operacoes" },
  { nome: "produtividade", rota: "/produtividade" },
  { nome: "negocios", rota: "/negocios" },
  { nome: "admin", rota: "/admin" },
  { nome: "avisos", rota: "/avisos" },
];

async function instalarMocksResponsividade(page: Page, autenticado = true): Promise<void> {
  await page.route("**/api/v1/**", async (route) => {
    const reqUrl = new URL(route.request().url());
    const p = reqUrl.pathname.replace(/^\/api\/v1/, "");

    if (p === "/auth/sessao") {
      if (!autenticado) {
        return route.fulfill({
          status: 401,
          contentType: "application/json",
          body: '{"erro":"nao_autenticado"}',
        });
      }
      return route.fulfill({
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
          modulos: [
            "nucleo",
            "cadastros",
            "placas",
            "contratos",
            "financeiro",
            "conciliacao",
            "integracoes",
            "comercial",
            "operacoes",
            "produtividade",
            "negocios",
            "indicadores",
            "avisos",
            "ajuda",
          ],
          permissoes: {},
          csrf: "csrf-resp",
        }),
      });
    }

    if (p === "/avisos/contador") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: '{"nao_lidos":2}',
      });
    }

    if (p === "/indicadores/inicio" || p.startsWith("/indicadores/")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          perfil: "gestor",
          categorias: ["2026-10", "2026-11"],
          series: [{ nome: "Recebido", dados: ["380000", "400000"] }],
          total: {
            financeiro: {
              previsto_centavos: "15000000",
              recebido_centavos: "14000000",
              atrasado_centavos: "1000000",
              despesas_centavos: "500000",
              repasses_pendentes_centavos: "800000",
              saldo_razao_centavos: "3500000",
              cobrancas_total: 50,
              cobrancas_pagas: 40,
              cobrancas_no_prazo: 30,
              cobrancas_atrasadas: 10,
              inadimplencia_pb: 2000,
              adimplencia_pb: 8000,
              pontualidade_pb: 6000,
            },
            comercial: {
              leads_total: 20,
              leads_ativos: 15,
              leads_ganhos: 4,
              leads_perdidos: 1,
              sla_cumprido: 14,
              sla_estourado: 2,
              followups_pendentes: 3,
              taxa_conversao_pb: 2000,
              sla_cumprido_pb: 8750,
            },
            administrativo: {
              imoveis_total: 100,
              imoveis_locados: 15,
              imoveis_disponiveis: 85,
              imoveis_pendentes: 0,
              pessoas_pendentes: 1,
              taxa_ocupacao_pb: 1500,
              contratos_ativos: 15,
              contratos_a_vencer_60d: 2,
              manutencoes_abertas: 2,
              manutencoes_recorrentes: 0,
              vistorias_abertas: 1,
              seguros_a_vencer_30d: 1,
            },
          },
          atividade_recente: [],
          periodo: { tipo: "mes", inicio: "2026-11-01", fim: "2026-11-30" },
        }),
      });
    }

    if (p === "/cadastros/imoveis") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          dados: [
            {
              id: 1,
              codigo: "LO00034",
              tipo: "loja",
              endereco: "Rua das Palmeiras 100, 109 - Itaim Bibi, São Paulo",
              pretensao: "locacao",
              situacao: "disponivel",
              locado: false,
              pendente: false,
            },
          ],
          total: 1,
          kpis: { total: 100, locados: 15, disponiveis: 85, pendentes: 0 },
        }),
      });
    }

    if (p === "/comercial/funil" || p === "/comercial/leads") {
      const lead = {
        id: 197,
        codigo: "LE00397",
        nome: "Interessado Lead 197",
        telefone: "11999990197",
        etapa: "novo",
        imovel_codigo: "AP00034",
        responsavel_id: 1,
        responsavel_nome: "Corretor Mendes",
        sla_status: "pendente",
        sla_restante_min: 2,
        versao: 1,
      };
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          dados: [lead],
          total: 1,
          colunas: [
            { etapa: "novo", nome: "Novo", leads: [lead] },
            { etapa: "contato", nome: "Contato", leads: [] },
          ],
        }),
      });
    }

    if (p === "/kanban/quadros") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ dados: [{ id: 1, nome: "Tarefas", tipo: "tarefas" }] }),
      });
    }

    if (p === "/kanban/quadros/1") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: 1,
          nome: "Tarefas",
          tipo: "tarefas",
          imovel_id: null,
          colunas: [
            { id: 10, quadro_id: 1, nome: "A fazer", posicao: "1000", regra: null, cards: [] },
          ],
        }),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ dados: [], total: 0, itens: [], resumo: {} }),
    });
  });
}

test.describe("Responsividade 360 / 768 / 1024 / 1440", () => {
  test("nenhuma rota tem overflow horizontal, alvo de toque < 44px em 360px ou violação axe grave", async ({
    browser,
  }) => {
    test.setTimeout(180_000);

    for (const item of ROTAS_PRINCIPAIS) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await instalarMocksResponsividade(page, !item.publico);

      for (const vp of VIEWPORTS) {
        await page.setViewportSize(vp);
        await page.goto(item.rota, { waitUntil: "domcontentloaded" });
        await page
          .waitForFunction(
            () => !(document.body.textContent ?? "").includes("Carregando módulo"),
            undefined,
            { timeout: 10_000 },
          )
          .catch(() => {});
        await page.waitForTimeout(150);

        const scroll = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        expect(
          scroll.scrollWidth,
          `Overflow horizontal em ${item.nome} (${vp.width}x${vp.height})`,
        ).toBeLessThanOrEqual(scroll.innerWidth);

        if (vp.width === 360) {
          const alvosPequenos = await page.evaluate(() => {
            const seletores =
              "button, a[href], input:not([type='hidden']):not([type='checkbox']):not([type='radio']), select, textarea, [role='button'], [role='tab']";
            const falhas: string[] = [];
            for (const el of document.querySelectorAll(seletores)) {
              const st = window.getComputedStyle(el);
              if (st.display === "none" || st.visibility === "hidden" || st.opacity === "0") {
                continue;
              }
              if (el.classList.contains("skip-link") || el.classList.contains("sr-only")) {
                continue;
              }
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) {
                continue;
              }
              if (r.width < 44 || r.height < 44) {
                const txt = (el.textContent ?? el.getAttribute("aria-label") ?? "")
                  .trim()
                  .slice(0, 24);
                falhas.push(
                  `${el.tagName.toLowerCase()}[${txt}] (${Math.round(r.width)}x${Math.round(r.height)})`,
                );
              }
            }
            return falhas;
          });
          expect(alvosPequenos, `Alvos de toque < 44px em ${item.nome} (360px)`).toEqual([]);

          const axe = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
            .analyze();
          const graves = axe.violations.filter(
            (v) => v.impact === "serious" || v.impact === "critical",
          );
          expect(graves, `Violações Axe em ${item.nome} (360px)`).toEqual([]);
        }
      }

      await context.close();
    }
  });

  test("menu mobile do shell abre, navega e fecha em 360x740", async ({ page }) => {
    await instalarMocksResponsividade(page, true);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/", { waitUntil: "domcontentloaded" });

    const btnMenu = page.getByRole("button", { name: "Abrir menu de navegação" });
    await expect(btnMenu).toBeVisible();
    await btnMenu.click();

    const navMovel = page.getByRole("navigation", { name: "Navegação móvel" });
    await expect(navMovel).toBeVisible();

    await navMovel.getByRole("link", { name: "Imóveis" }).click();
    await expect(page).toHaveURL(/\/cadastros\/imoveis/);
    await expect(navMovel).not.toBeVisible();
  });
});
