import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const LARGURAS = [360, 768, 1280] as const;
const TEMAS = ["light", "dark"] as const;

const ROTAS_CAPTURA: Array<{ nome: string; rota: string; aba?: string }> = [
  { nome: "comercial-funil", rota: "/comercial" },
  { nome: "imoveis", rota: "/cadastros/imoveis" },
  { nome: "produtividade-kanban", rota: "/produtividade" },
  { nome: "produtividade-agenda", rota: "/produtividade", aba: "Agenda" },
  { nome: "produtividade-notas", rota: "/produtividade", aba: "Notas em blocos" },
  { nome: "produtividade-tabelas", rota: "/produtividade", aba: "Tabelas livres" },
  { nome: "placas", rota: "/cadastros/placas" },
  { nome: "dashboards", rota: "/dashboards" },
  { nome: "inicio", rota: "/" },
];

async function instalarMocksLayout(page: Page): Promise<void> {
  const hoje = "2026-11-24";
  await page.route("**/api/v1/**", async (route) => {
    const reqUrl = new URL(route.request().url());
    const p = reqUrl.pathname.replace(/^\/api\/v1/, "");

    if (p === "/auth/sessao") {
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
          csrf: "csrf-layout",
        }),
      });
    }

    if (p === "/avisos/contador") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: '{"nao_lidos":1}',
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
              previsto_centavos: "500000",
              recebido_centavos: "400000",
              atrasado_centavos: "100000",
              despesas_centavos: "50000",
              repasses_pendentes_centavos: "80000",
              saldo_razao_centavos: "350000",
              cobrancas_total: 5,
              cobrancas_pagas: 4,
              cobrancas_no_prazo: 3,
              cobrancas_atrasadas: 1,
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

    if (p === "/comercial/funil" || p === "/comercial/leads") {
      const leads = [
        {
          id: 197,
          codigo: "LE00397",
          nome: "Interessado Lead 197",
          telefone: "11999990197",
          etapa: "novo",
          imovel_codigo: "AP00034",
          responsavel_id: 1,
          responsavel_nome: "Corretor Mendes 6",
          sla_status: "pendente",
          sla_restante_min: 2,
          versao: 1,
        },
        {
          id: 198,
          codigo: "LE00398",
          nome: "Interessado Lead 198",
          telefone: "11999990198",
          etapa: "contato",
          imovel_codigo: "CA00034",
          responsavel_id: 1,
          responsavel_nome: "Corretor Mendes 6",
          sla_status: "cumprido",
          sla_restante_min: null,
          versao: 1,
        },
        {
          id: 199,
          codigo: "LE00399",
          nome: "Interessado Lead 199",
          telefone: "11999990199",
          etapa: "visita",
          imovel_codigo: "SA00034",
          responsavel_id: 1,
          responsavel_nome: "Corretor Mendes 7",
          sla_status: "cumprido",
          sla_restante_min: null,
          versao: 1,
        },
        {
          id: 200,
          codigo: "LE00400",
          nome: "Interessado Lead 200",
          telefone: "11999990200",
          etapa: "proposta",
          imovel_codigo: "LO00034",
          responsavel_id: 1,
          responsavel_nome: "Corretor Mendes 8",
          sla_status: "cumprido",
          sla_restante_min: null,
          versao: 1,
        },
        {
          id: 194,
          codigo: "LE00394",
          nome: "Interessado Lead 194",
          telefone: "11999990194",
          etapa: "negociacao",
          imovel_codigo: "LO00033",
          responsavel_id: 1,
          responsavel_nome: "Corretor Mendes 9",
          sla_status: "cumprido",
          sla_restante_min: null,
          versao: 1,
        },
      ];
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          dados: leads,
          total: leads.length,
          colunas: [
            { etapa: "novo", nome: "Novo", leads: [leads[0]] },
            { etapa: "contato", nome: "Contato", leads: [leads[1]] },
            { etapa: "visita", nome: "Visita", leads: [leads[2]] },
            { etapa: "proposta", nome: "Proposta", leads: [leads[3]] },
            { etapa: "negociacao", nome: "Negociação", leads: [leads[4]] },
          ],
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
            {
              id: 2,
              codigo: "AP00033",
              tipo: "apartamento",
              endereco: "Rua das Palmeiras 91, 100 - Bela Vista, São Paulo",
              pretensao: "ambos",
              situacao: "locado",
              locado: true,
              pendente: false,
            },
          ],
          total: 2,
          kpis: { total: 100, locados: 15, disponiveis: 85, pendentes: 0 },
        }),
      });
    }

    if (p === "/kanban/quadros") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ dados: [{ id: 1, nome: "Tarefas Diárias", tipo: "tarefas" }] }),
      });
    }

    if (p === "/kanban/quadros/1") {
      return route.fulfill({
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
    }

    if (p === "/agenda/compromissos") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          dados: [
            {
              id: 12,
              titulo: "Compromisso Agenda #12 com título bem longo para testar quebra",
              descricao: "Visita técnica no imóvel",
              inicio: "2026-11-24T09:00:00.000Z",
              fim: "2026-11-24T10:00:00.000Z",
              categoria: "publico",
              visibilidade: "publico",
              criador_id: 1,
            },
            {
              id: 13,
              titulo: "Compromisso Agenda #13",
              descricao: null,
              inicio: "2026-11-25T14:00:00.000Z",
              fim: "2026-11-25T15:00:00.000Z",
              categoria: "pessoal",
              visibilidade: "pessoal",
              criador_id: 1,
            },
          ],
        }),
      });
    }

    if (p === "/notas") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          dados: [
            {
              id: 1,
              titulo: "Ata de reunião comercial",
              conteudo_json: {
                type: "doc",
                content: [{ type: "paragraph", content: [{ type: "text", text: "Resumo" }] }],
              },
              atualizado_em: "2026-11-24T10:00:00.000Z",
            },
          ],
        }),
      });
    }

    if (p === "/tabelas-livres") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          dados: [
            {
              id: 1,
              nome: "Controle de Chaves",
              colunas: ["Imóvel", "Status"],
              linhas: [["AP00034", "Disponível"]],
            },
          ],
        }),
      });
    }

    if (p.startsWith("/placas")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          dados: [],
          colunas: [],
          resumo: { total: 0 },
        }),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ dados: [], total: 0 }),
    });
  });
}

test.describe("Layout responsivo 360/768/1280 claro e escuro", () => {
  test("captura opcional e validação 360px sem rolagem horizontal", async ({ page }) => {
    test.setTimeout(120_000);
    const captureDir = process.env.CAPTURE_DIR;
    const onlyCapture = process.env.ONLY_CAPTURE === "1";

    await instalarMocksLayout(page);

    const larguras = captureDir ? LARGURAS : ([360] as const);
    const temas = captureDir ? TEMAS : (["light", "dark"] as const);

    for (const largura of larguras) {
      await page.setViewportSize({ width: largura, height: 800 });
      for (const tema of temas) {
        await page.emulateMedia({ colorScheme: tema });
        for (const item of ROTAS_CAPTURA) {
          await page.goto(item.rota, { waitUntil: "domcontentloaded" });
          await page.evaluate((t) => {
            document.documentElement.dataset.theme = t;
          }, tema);
          await page.waitForFunction(
            () => !(document.body.textContent ?? "").includes("Carregando módulo"),
            undefined,
            { timeout: 10_000 },
          );
          if (item.aba) {
            const tab = page.getByRole("tab", { name: item.aba });
            if (await tab.isVisible()) {
              await tab.click();
              await page.waitForTimeout(150);
            }
          }

          if (captureDir) {
            fs.mkdirSync(captureDir, { recursive: true });
            const file = path.join(captureDir, `${item.nome}-${largura}-${tema}.png`);
            await page.screenshot({ path: file, fullPage: false });
          }

          if (!onlyCapture) {
            const scroll = await page.evaluate(() => ({
              scrollWidth: document.documentElement.scrollWidth,
              innerWidth: window.innerWidth,
            }));
            expect(
              scroll.scrollWidth,
              `Rolagem horizontal em ${item.nome} (${largura}px, ${tema}): scrollWidth=${scroll.scrollWidth} > innerWidth=${scroll.innerWidth}`,
            ).toBeLessThanOrEqual(scroll.innerWidth);

            if (largura === 360) {
              const axe = await new AxeBuilder({ page })
                .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
                .analyze();
              const graves = axe.violations.filter(
                (v) => v.impact === "serious" || v.impact === "critical",
              );
              expect(graves, `Violações Axe em ${item.nome} (${largura}px, ${tema})`).toEqual([]);
            }
          }
        }
      }
    }
  });
});
