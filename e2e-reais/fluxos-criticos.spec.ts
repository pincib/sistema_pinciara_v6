import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

function gerarCpfSintetico(base9: string): string {
  const digitos = base9.split("").map((c) => Number.parseInt(c, 10));
  const calcDigito = (arr: number[]) => {
    const soma = arr.reduce((acc, d, idx) => acc + d * (arr.length + 1 - idx), 0);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  const d1 = calcDigito(digitos);
  const d2 = calcDigito([...digitos, d1]);
  return `${base9}${d1}${d2}`;
}

function dataHojeSp(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

test.describe("11.1 — E2E fluxos críticos contra API e PostgreSQL reais", () => {
  test("login -> imóvel+proprietário -> contrato+cobrança+baixa+repasse+fechar mês -> lead ganho->inquilino pendente -> kanban -> alternar tema", async ({
    page,
  }) => {
    const hoje = dataHojeSp();
    const compAtual = hoje.slice(0, 7);
    const inicioMes = `${compAtual}-01`;

    // 1. Login real com gestor semeado em pinciara_test
    await page.goto("/login");
    await page.getByLabel(/E-mail/i).fill("gestor.e2e@pinciara.local");
    await page.getByLabel(/^Senha/i).fill("SenhaForteE2e1!");
    await page.getByRole("button", { name: /Entrar/i }).click();
    await expect(page.getByRole("heading", { name: /Bem-vindo, Maria Gestora/i })).toBeVisible();

    // 2. Cadastrar imóvel com proprietário inline (100%)
    await page.goto("/cadastros/imoveis/novo");
    await expect(page.getByRole("heading", { name: /Novo imóvel/i })).toBeVisible();
    await page.getByLabel(/Local das chaves/i).fill("Portaria");
    await page.getByLabel(/^CEP/i).fill("24230101");
    await page.getByLabel(/^Logradouro/i).fill("Rua Gavião Peixoto");
    await page.getByLabel(/^Número/i).fill("250");
    await page.getByLabel(/^Bairro/i).fill("Icaraí");
    await page.getByRole("button", { name: /Cadastrar novo proprietário inline/i }).click();
    await page.getByLabel(/Nome do proprietário inline/i).fill("Helena Rocha Sintética");
    await page.getByLabel(/CPF\/CNPJ inline/i).fill(gerarCpfSintetico("529982247"));
    await page.getByLabel(/Telefone inline/i).fill("21999991111");
    await page.getByRole("button", { name: /Salvar imóvel/i }).click();
    await expect(page.getByRole("heading", { name: /AP00001/i })).toBeVisible();
    await expect(page.getByText("Helena Rocha Sintética")).toBeVisible();

    // 3a. Cadastrar Inquilino vinculado ao imóvel 1 e Corretor para funil de leads
    await page.goto("/cadastros/pessoas/nova");
    await page.getByLabel(/Nome \/ Razão social/i).fill("Marcos Inquilino Sintético");
    await page.getByLabel(/CPF \/ CNPJ/i).fill(gerarCpfSintetico("390533447"));
    await page.getByLabel(/Telefone/i).fill("21988882222");
    await page.getByLabel(/Papel principal/i).selectOption("inquilino");
    await page.getByLabel(/ID imóvel de referência/i).fill("1");
    await page.getByLabel(/ID portal de origem/i).fill("1");
    await page.getByRole("button", { name: /Cadastrar pessoa/i }).click();
    await expect(page.getByRole("heading", { name: /Marcos Inquilino Sintético/i })).toBeVisible();

    await page.goto("/cadastros/pessoas/nova");
    await page.getByLabel(/Nome \/ Razão social/i).fill("Carlos Corretor Sintético");
    await page.getByLabel(/CPF \/ CNPJ/i).fill(gerarCpfSintetico("745028830"));
    await page.getByLabel(/Telefone/i).fill("21977774444");
    await page.getByLabel(/Papel principal/i).selectOption("corretor");
    await page.getByLabel(/CRECI/i).fill("CRECI-RJ-90001");
    await page.getByRole("button", { name: /Cadastrar pessoa/i }).click();
    await expect(page.getByRole("heading", { name: /Carlos Corretor Sintético/i })).toBeVisible();

    // 3b. Contrato com inquilino -> ativar -> gerar cobrança -> baixa -> repasse -> fechar mês
    await page.goto("/contratos/novo");
    await page.getByRole("combobox", { name: /^Imóvel/i }).selectOption({ index: 1 });
    await page.getByRole("textbox", { name: /^Início/i }).fill(inicioMes);
    await page.getByLabel(/Término/i).fill("2029-11-30");
    await page.getByLabel(/Data-base de reajuste/i).fill(inicioMes);
    await page.getByLabel(/Aluguel mensal/i).fill("2500,00");
    const inquilinoSelect = page.getByRole("combobox", { name: /^Inquilino/i });
    await expect(
      inquilinoSelect.locator("option", { hasText: "Marcos Inquilino Sintético" }),
    ).toHaveCount(1);
    const inquilinoVal = await inquilinoSelect
      .locator("option", { hasText: "Marcos Inquilino Sintético" })
      .getAttribute("value");
    if (!inquilinoVal) {
      throw new Error("Inquilino recém-cadastrado não encontrado no select");
    }
    await inquilinoSelect.selectOption(inquilinoVal);
    await page.getByRole("button", { name: /Salvar contrato/i }).click();
    await expect(page.getByRole("heading", { name: /CT00001/i })).toBeVisible();

    await page.getByRole("button", { name: /Ativar contrato/i }).click();
    await expect(page.getByText("ativo", { exact: true }).first()).toBeVisible();

    await page.goto("/financeiro");
    await page.getByRole("button", { name: /Gerar cobranças do mês/i }).click();
    await expect(page.getByRole("cell", { name: "CT00001" })).toBeVisible();

    await page.getByRole("button", { name: /Dar baixa/i }).click();
    const drawerBaixa = page.getByRole("dialog");
    await expect(drawerBaixa.getByText(/Total devido/i)).toBeVisible();
    await drawerBaixa.getByRole("button", { name: /Confirmar baixa/i }).click();
    await expect(page.getByRole("cell", { name: "paga" })).toBeVisible();

    await page.getByRole("tab", { name: /Repasses/i }).click();
    await page.getByRole("button", { name: /^Autorizar$/i }).click();
    await expect(page.getByRole("button", { name: /^Transferir$/i })).toBeVisible();
    await page.getByRole("button", { name: /^Transferir$/i }).click();
    const drawerTransf = page.getByRole("dialog");
    await drawerTransf.getByRole("button", { name: /Confirmar transferência/i }).click();
    await expect(page.getByRole("cell", { name: "transferido" })).toBeVisible();

    await page.getByRole("tab", { name: /Razão e fechamento/i }).click();
    await page.getByRole("button", { name: /Simular fechamento/i }).click();
    const btnFechar = page.getByRole("button", { name: /Fechar mês/i });
    await expect(btnFechar).toBeEnabled();
    await btnFechar.click();
    await expect(page.getByText(`Competência ${compAtual} fechada`).first()).toBeVisible();

    // 4. Lead -> ganho -> inquilino pendente
    await page.goto("/comercial");
    await page.getByRole("button", { name: /Novo lead/i }).click();
    const drawerLead = page.getByRole("dialog");
    await drawerLead.getByLabel(/^Nome/i).fill("Juliana Lead Sintética");
    await drawerLead.getByLabel(/Telefone/i).fill("21966665555");
    await drawerLead.getByLabel(/Portal de origem/i).selectOption({ index: 1 });
    await drawerLead.getByLabel(/Imóvel de interesse/i).selectOption({ index: 1 });
    await drawerLead.getByLabel(/Corretor responsável/i).selectOption({ index: 1 });
    await drawerLead.getByRole("button", { name: /Salvar lead/i }).click();

    await expect(page.getByText(/Juliana Lead Sintética/i).first()).toBeVisible();
    for (const etapa of ["contato", "visita", "proposta", "negociacao", "ganho"]) {
      await page.getByLabel(/Mover cartão .*Juliana Lead Sintética/i).selectOption(etapa);
      await expect(page.getByLabel(/Mover cartão .*Juliana Lead Sintética/i)).toHaveValue(etapa);
    }

    await page.goto("/cadastros/pendentes");
    await expect(page.getByText("Juliana Lead Sintética")).toBeVisible();

    // 5. Kanban mover card (Produtividade)
    await page.goto("/produtividade");
    await page.getByRole("button", { name: /Criar quadro inicial/i }).click();
    await expect(page.getByRole("button", { name: /Nova tarefa/i })).toBeVisible();
    await page.getByRole("button", { name: /Nova tarefa/i }).click();
    const drawerTarefa = page.getByRole("dialog");
    await drawerTarefa.getByLabel(/^Título/i).fill("Conferir documento CT00001");
    await drawerTarefa.getByRole("button", { name: /Criar tarefa/i }).click();

    const selectTarefa = page.getByLabel(/Mover cartão Conferir documento CT00001/i);
    await expect(selectTarefa).toBeVisible();
    const opcoes = await selectTarefa.locator("option").allTextContents();
    const valorDestino = await selectTarefa.locator("option").nth(1).getAttribute("value");
    expect(opcoes.length).toBeGreaterThanOrEqual(2);
    if (!valorDestino) {
      throw new Error("Coluna destino do Kanban não encontrada");
    }
    await selectTarefa.selectOption(valorDestino);
    await expect(selectTarefa).toHaveValue(valorDestino);

    // 6. Alternar tema claro/escuro com persistência e zero overflow / Axe
    const botaoTema = page.getByRole("button", { name: /Tema/i });
    const antes = await page.locator("html").getAttribute("data-theme");
    await botaoTema.click();
    const depois = await page.locator("html").getAttribute("data-theme");
    expect(depois).not.toBe(antes);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", String(depois));

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
      [],
    );
  });
});
