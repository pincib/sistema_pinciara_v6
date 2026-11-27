import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const ROTAS_AUTENTICADAS = [
  "/",
  "/dashboards",
  "/admin",
  "/cadastros/imoveis",
  "/cadastros/imoveis/novo",
  "/cadastros/imoveis/1",
  "/cadastros/pessoas",
  "/cadastros/pessoas/nova",
  "/cadastros/pessoas/1",
  "/cadastros/edificios",
  "/cadastros/placas",
  "/cadastros/pendentes",
  "/cadastros/importacao",
  "/contratos",
  "/contratos/novo",
  "/contratos/1",
  "/financeiro",
  "/conciliacao",
  "/integracoes",
  "/comercial",
  "/comercial/leads/1",
  "/operacoes",
  "/produtividade",
  "/negocios",
  "/negocios/proprietarios/1",
  "/ajuda",
  "/avisos",
  "/trocar-senha",
];

async function instalarMocksCompletos(page: Page): Promise<void> {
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
          csrf: "csrf-a11y",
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

    if (p === "/indicadores/inicio") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          perfil: "gestor",
          categorias: ["2026-11"],
          series: [{ nome: "Valor", dados: ["100000"] }],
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
              leads_total: 4,
              leads_ativos: 3,
              leads_ganhos: 1,
              leads_perdidos: 0,
              sla_cumprido: 3,
              sla_estourado: 1,
              followups_pendentes: 2,
              taxa_conversao_pb: 2500,
              sla_cumprido_pb: 7500,
            },
            administrativo: {
              imoveis_total: 10,
              imoveis_locados: 8,
              imoveis_disponiveis: 2,
              imoveis_pendentes: 1,
              pessoas_pendentes: 1,
              taxa_ocupacao_pb: 8000,
              contratos_ativos: 8,
              contratos_a_vencer_60d: 1,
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

    if (p.startsWith("/indicadores/")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          categorias: ["2026-11"],
          series: [{ nome: "Valor", dados: ["100000"] }],
          total: {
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
            leads_total: 4,
            leads_ativos: 3,
            leads_ganhos: 1,
            leads_perdidos: 0,
            sla_cumprido: 3,
            sla_estourado: 1,
            followups_pendentes: 2,
            taxa_conversao_pb: 2500,
            sla_cumprido_pb: 7500,
            imoveis_total: 10,
            imoveis_locados: 8,
            imoveis_disponiveis: 2,
            imoveis_pendentes: 1,
            pessoas_pendentes: 1,
            taxa_ocupacao_pb: 8000,
            contratos_ativos: 8,
            contratos_a_vencer_60d: 1,
            manutencoes_abertas: 2,
            manutencoes_recorrentes: 0,
            vistorias_abertas: 1,
            seguros_a_vencer_30d: 1,
          },
          periodo: { tipo: "mes", inicio: "2026-11-01", fim: "2026-11-30" },
        }),
      });
    }

    if (p === "/imoveis/1") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: 1,
          codigo: "AP00001",
          tipo_imovel: "apartamento",
          edificio_id: null,
          logradouro: "Rua Gavião Peixoto",
          numero: "250",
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
          pendente: false,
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
          proprietarios: [],
        }),
      });
    }

    if (p === "/pessoas/1") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: 1,
          codigo: "PR00001",
          nome_razao: "Helena Rocha",
          tipo_pessoa: "PF",
          cpf_cnpj_mascarado: "***.111.222-**",
          telefone_principal: "21999991111",
          email: null,
          papeis: ["proprietario"],
          pendencia_cadastro: false,
          ativo: true,
          campos: {},
          versao: 1,
        }),
      });
    }

    if (p === "/contratos/1") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: 1,
          codigo: "CT00001",
          imovel_id: 1,
          imovel_codigo: "AP00001",
          imovel_endereco: "Rua Gavião Peixoto, 250",
          fiador_id: null,
          status: "ativo",
          tipo_locacao: "residencial",
          inicio: "2026-11-01",
          fim: "2029-11-30",
          data_base: "2026-11-01",
          dia_vencimento: 5,
          aluguel_centavos: "250000",
          taxa_adm_pb: 1000,
          indice_reajuste: "IGP-M",
          multa_rescisao_meses: 3,
          multa_rescisao_centavos: null,
          observacoes: null,
          campos: {},
          ativado_em: "2026-11-01T10:00:00.000Z",
          encerrado_em: null,
          versao: 1,
          criado_em: "2026-11-01T10:00:00.000Z",
          atualizado_em: "2026-11-01T10:00:00.000Z",
          deletado_em: null,
          inquilinos: [],
        }),
      });
    }

    if (p === "/leads/1") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: 1,
          codigo: "LE00001",
          tipo_registro: "lead",
          nome: "Lead A11y",
          telefone: "21977771111",
          email: null,
          portal_origem_id: 1,
          portal_origem_nome: "Zap Imóveis",
          corretor_id: 1,
          corretor_nome: "Corretor",
          etapa: "novo",
          motivo_perda: null,
          motivo_detalhe: null,
          status_sla: "pendente",
          data_limite_sla: "2026-11-25T10:00:00.000Z",
          data_primeiro_contato: null,
          orcamento_centavos: "300000",
          preferencias: null,
          campos: {},
          imovel_principal_id: null,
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
        }),
      });
    }

    if (p === "/negocios/placas/quadro" || p === "/placas/quadro") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          colunas: { minimo: [], estoque: [], a_fazer: [], utilizadas: [], manutencao: [] },
          faltas: [],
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
    }

    if (p === "/negocios/atualizacao/quadro") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ciclo: {
            id: 1,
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
                ciclo_id: 1,
                proprietario_pessoa_id: 1,
                proprietario_codigo: "PR00001",
                proprietario_nome: "Helena Rocha",
                proprietario_telefone: "21999991111",
                coluna: "atualizar",
                ultimo_contato_em: null,
                ultimo_atualizado_em: null,
                versao: 1,
                total_imoveis_ativos: 1,
                imoveis_inativos: [],
              },
            ],
            contatado: [],
            atualizado: [],
            retirado: [],
          },
          contadores: { atualizar: 1, contatado: 0, atualizado: 0, retirado: 0 },
          progresso: { concluidos: 0, total: 0, percentual_pb: 0 },
        }),
      });
    }

    if (p === "/negocios/modelos/atualizacao-bimestral") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: 1,
          chave: "atualizacao_bimestral",
          titulo: "Atualização bimestral",
          texto_original: "Olá {{nome}}",
          texto: "Olá {{nome}}",
          versao: 1,
          atualizado_em: "2026-11-01T10:00:00.000Z",
        }),
      });
    }

    if (p === "/negocios/atualizacao/proprietarios/1/whatsapp") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          proprietario_pessoa_id: 1,
          ddi_aplicado: "55",
          ddd_aplicado: null,
          telefone_wa: "5521999991111",
          mensagem: "Olá Helena Rocha",
          url: "https://wa.me/5521999991111",
        }),
      });
    }

    if (p === "/financeiro/razao") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ dados: [], total: 0, saldo_atual_centavos: "0" }),
      });
    }

    if (p === "/financeiro/grade") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ano: 2026, linhas: [] }),
      });
    }

    if (p === "/financeiro/inadimplencia") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ total_centavos: "0", quantidade: 0, contratos: [], dados: [] }),
      });
    }

    if (p === "/financeiro/razao/competencias") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ dados: [], total: 0 }),
      });
    }

    if (p === "/avisos/preferencias") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ usuario_id: 1, sino: true, atualizado_em: null }),
      });
    }

    if (p === "/ajuda/guia") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          blocos: [
            {
              bloco: "contrato",
              titulo: "1. Contrato de Locação e Garantias",
              resumo: "O contrato vincula imóvel ativo e inquilinos somando 100%.",
              detalhes: ["Valores em centavos."],
              visto: false,
              visto_em: null,
            },
          ],
          glossario: [
            {
              termo: "caucao",
              titulo: "Caução",
              definicao: "Modalidade de garantia.",
            },
          ],
          exemplo_numerico: {
            entradas: {
              aluguel_mensal_centavos: "1000000",
              inicio_contrato: "2026-11-16",
              fim_contrato: "2027-11-15",
              competencia: "2026-11",
              condominio_nao_repassavel_centavos: "60000",
              taxa_adm_pb: 1000,
              vencimento: "2026-11-20",
              data_pagamento: "2026-11-25",
            },
            cobranca: {
              dias_vigencia: 15,
              dias_mes: 30,
              aluguel_pro_rata_centavos: "500000",
              aluguel_pro_rata_formatado: "R$ 5.000,00",
              condominio_centavos: "60000",
              valor_nominal_centavos: "560000",
              valor_nominal_formatado: "R$ 5.600,00",
            },
            baixa: {
              dias_atraso: 5,
              multa_centavos: "11200",
              multa_formatada: "R$ 112,00",
              juros_centavos: "933",
              juros_formatado: "R$ 9,33",
              total_pago_centavos: "572133",
              total_pago_formatado: "R$ 5.721,33",
            },
            repasse: {
              base_total_centavos: "512133",
              base_total_formatada: "R$ 5.121,33",
              taxa_adm_total_centavos: "50000",
              taxa_adm_total_formatada: "R$ 500,00",
              parcelas: [],
            },
          },
        }),
      });
    }

    if (p === "/modulos" || p === "/modulos/matriz") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ dados: [] }),
      });
    }

    if (p.includes("/config") || p === "/comercial/modelo-followup") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ texto: "Olá {{nome}}", campos: [] }),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ dados: [], total: 0, resumo: {} }),
    });
  });
}

async function auditarRota(page: Page, rota: string, esquema: "light" | "dark"): Promise<void> {
  const errosPagina: string[] = [];
  const aoErro = (err: Error) => errosPagina.push(err.message);
  page.on("pageerror", aoErro);
  try {
    await page.emulateMedia({ colorScheme: esquema });
    await page.goto(rota, { waitUntil: "networkidle" });
    await page.evaluate((tema) => {
      document.documentElement.dataset.theme = tema;
    }, esquema);
    await page.waitForFunction(
      () => !(document.body.textContent ?? "").includes("Carregando módulo"),
      undefined,
      { timeout: 10_000 },
    );
    expect(errosPagina, `Erros JS em ${rota} (${esquema})`).toEqual([]);
    await expect(
      page.locator("h1").first(),
      `<h1> ausente em ${rota} (${esquema}) url=${page.url()}`,
    ).toBeVisible();

    const semOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(semOverflow, `Overflow horizontal em ${rota} (${esquema})`).toBe(true);

    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    const focoVisivel = await page.evaluate(() => {
      const ativo = document.activeElement;
      if (!ativo || ativo === document.body) return false;
      const st = getComputedStyle(ativo);
      const temOutline = st.outlineStyle !== "none" && Number.parseFloat(st.outlineWidth) > 0;
      const temBoxShadow = st.boxShadow !== "none";
      return temOutline || temBoxShadow || ativo.matches(":focus-visible");
    });
    expect(focoVisivel, `Foco visível ausente após Tab em ${rota} (${esquema})`).toBe(true);

    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    const graves = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(graves, `Violações Axe em ${rota} (${esquema}): ${JSON.stringify(graves)}`).toEqual([]);
    const moderadas = axe.violations.filter((v) => v.impact === "moderate");
    expect(
      moderadas,
      `Violações moderadas Axe em ${rota} (${esquema}): ${JSON.stringify(moderadas.map((m) => ({ id: m.id, desc: m.description, nodes: m.nodes.map((n) => n.html) })))}`,
    ).toEqual([]);
  } finally {
    page.off("pageerror", aoErro);
  }
}

test.describe("Acessibilidade em todas as rotas", () => {
  test("login, /design e /design/shell passam sem violações em claro e escuro", async ({
    page,
  }) => {
    await page.route("**/api/v1/auth/sessao", async (route) => {
      await route.fulfill({ status: 401, contentType: "application/json", body: "{}" });
    });

    for (const rota of ["/login", "/design", "/design/shell"]) {
      await auditarRota(page, rota, "light");
      await auditarRota(page, rota, "dark");
    }
  });

  for (let i = 0; i < ROTAS_AUTENTICADAS.length; i += 7) {
    const bloco = ROTAS_AUTENTICADAS.slice(i, i + 7);
    test(`rotas autenticadas [${i + 1}..${i + bloco.length}] passam no Axe e teclado (claro e escuro)`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      await instalarMocksCompletos(page);
      for (const rota of bloco) {
        await auditarRota(page, rota, "light");
        await auditarRota(page, rota, "dark");
      }
    });
  }
});
