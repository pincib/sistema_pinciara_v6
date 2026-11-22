# Inventário de Refino — Etapa 1

Consolidação dos achados por categoria (Texto, Visual, Código, Repositório), todos com `arquivo:linha`.

## 1. Texto (5.1)

| ID | Arquivo:Linha | Trecho | Por que denuncia | Ação proposta | Prioridade |
|---|---|---|---|---|---|
| T01 | `apps/web/src/contratos/ContratoFichaPage.tsx:366` | `Regra caução (P11): ${avisoCaucao}` | Código interno `P11` na tela | Remover `(P11)` | Alta |
| T02 | `apps/web/src/financeiro/tabs/IrrfFeriadosTab.tsx:104` | `Atenção contábil (P2): ${avisoIrrf}` | Código interno `P2` na tela | Remover `(P2)` | Alta |
| T03 | `apps/web/src/produtividade/ProdutividadePage.tsx:26-29` | `Kanban de tarefas, agenda semanal/mensal/diária com feed ICS, notas em árvore Tiptap e tabelas dinâmicas.` | Subtítulo lista features + jargão `Tiptap` e `ICS` | Remover subtítulo (ou resumir sem jargão conforme decisão) | Alta |
| T04 | `apps/web/src/produtividade/tabs/AgendaTab.tsx:99,172,182,183` | `feed ICS`, `link ICS`, `URL do feed ICS` | Jargão técnico `ICS` na interface | Trocar por `link de calendário` / `calendário externo` | Alta |
| T05 | `apps/web/src/ajuda-avisos/AjudaPage.tsx:24,101-104,212` | `Automático no servidor`, `valores exatos do backend` | Jargão técnico (`servidor`, `backend`) | Trocar por `Automático pelo sistema` / `Exemplo prático de cálculo` | Alta |
| T06 | `apps/web/src/financeiro/FinanceiroPage.tsx:24-28,54-57,69` | `operação idempotente — não duplica`, `calculadas em centavos no servidor`, `hash do razão` | Jargão técnico + travessão + subtítulo listando abas | Reescrever em linguagem de negócio direta | Alta |
| T07 | `apps/web/src/financeiro/tabs/CobrancasTab.tsx:415` | `Encargos calculados para a data (servidor)` | Jargão `(servidor)` | Remover `(servidor)` | Alta |
| T08 | `apps/web/src/cadastros/ImovelFormPage.tsx:193,636,682,721,752,766` | `Cadastrar novo proprietário inline`, `CPF/CNPJ inline` | Jargão técnico `inline` | Trocar por `Novo proprietário` / `Cadastrar proprietário` | Alta |
| T09 | `apps/web/src/cadastros/ImportacaoPage.tsx:110,246,250` | `Dry-run`, `Etapa 3 - Dry-run` | Jargão técnico inglês `Dry-run` | Trocar por `Validação prévia` | Alta |
| T10 | `apps/web/src/nucleo/admin/AdminListasCadastrosTab.tsx:275,343` | `Campos marcados pelo PRD`, `Travado PRD` | Código interno `PRD` na tela | Trocar por `Obrigatório pelo sistema` | Alta |
| T11 | `apps/web/src/placas/PlacasPage.tsx:253,364,416,419,688` | `À Fazer`, `histórico append-only`, `Placas e Quadro de Estoque` | Crase incorreta, jargão `append-only`, Title Case | Corrigir para `A fazer`, título `Placas`, remover subtítulo | Alta |
| T12 | `apps/web/src/contratos/ContratoFichaPage.tsx:332` | `Linha do tempo append-only` | Jargão `append-only` | Trocar por `Linha do tempo` | Alta |
| T13 | `apps/web/src/ajuda-avisos/AvisosPage.tsx:103` | `Alertas operacionais in-app` | Jargão `in-app` | Trocar por `Alertas do sistema` | Média |
| T14 | `apps/web/src/app/App.tsx:647-648` | `Tela em implantação` / `Este módulo está preparado no shell e será liberado nas próximas etapas.` | Jargão `shell` e `próximas etapas` | Trocar para `Página não encontrada` com link para Início | Média |
| T15 | `apps/web/src/graficos/GraficosCompartilhados.tsx:194,269,382` | `pontos-base no servidor`, `pipeline comercial` | Jargão técnico + anglicismo | Trocar por `Percentuais consolidados` e `funil comercial` | Média |
| T16 | `apps/web/src/nucleo/AdminPage.tsx:67`, `ImoveisListPage.tsx:115`, `PessoasListPage.tsx:64`, `ContratosListPage.tsx:177`, `ComercialPage.tsx:321`, `OperacoesPage.tsx:28`, `NegociosPage.tsx:265`, `DashboardsPage.tsx:94` | Subtítulos que listam abas/funcionalidades | Padrão genérico de IA (lista de features sob `<h1>`) | Remover ou encurtar conforme decisão do usuário (3.2) | Média |
| T17 | `apps/web/src/design/componentes/EstadosEFaixas.tsx:20` + 14 arquivos `.tsx` | Travessão longo (`—`) em frases de UI (35+ ocorrências) | Muleta de pontuação (5.1) | Trocar por `:`, `·` ou duas linhas; manter `—` só em célula vazia se necessário (ou `-`) | Média |
| T18 | `EstadosEFaixas.tsx:61`, `ImoveisListPage.tsx:233`, `PessoasListPage.tsx:143`, `ContratosListPage.tsx:231`, `CobrancasTab.tsx:320`, `RepassesTab.tsx:145`, `ConciliacaoPage.tsx:302`, `AjudaPage.tsx:335` | `Nenhum(a) ... encontrado(a)` sem ação | Estado vazio genérico sem ação (5.1) | Reescrever dizendo o que falta + oferecer botão de ação | Média |
| T19 | `LoginPage.tsx:28,68`, `TrocarSenhaPage.tsx:86`, `LeadFichaPage.tsx:254`, `App.tsx:187` | Mistura `você`/`seu` vs impessoal | Tratamento inconsistente (5.1) | Unificar conforme decisão do usuário (3.2) | Média |
| T20 | `ImoveisListPage.tsx:270` vs `195` | `Livre` vs `Disponível` | Dois termos para o mesmo estado | Unificar em `Disponível` | Baixa |

## 2. Visual e Layout (5.2)

| ID | Arquivo:Linha | Trecho | Por que denuncia | Ação proposta | Prioridade |
|---|---|---|---|---|---|
| V01 | `FinanceiroPage.tsx:51-54`, `ConciliacaoPage.tsx:199-202`, `IntegracoesPage.tsx:101-104`, `ComercialPage.tsx:318-321`, `LeadFichaPage.tsx:225-230`, `OperacoesPage.tsx:25-28`, `ProdutividadePage.tsx:23-26` | `.pagina-cabecalho`, `.pagina-titulo`, `.pagina-subtitulo` | Classes **não existem no CSS**; `<h1>` cai no `2em` default do navegador em vez de 18 px | Trocar para `.lista-cabecalho`, `.titulo-pagina`, `.texto-apoio` | Crítica |
| V02 | `apps/web/src/shell/shell.css:55,136,222`, `apps/web/src/nucleo/nucleo.css:16` | `box-shadow: 0 8px 20px ...` / `0 12px 28px ...` | Sombra pesada proibida em `03` §3.6 e detector D4 | Remover `box-shadow` pesado (usar borda de 1 px `var(--border)`) | Alta |
| V03 | `apps/web/src/design/base.css:143-154` | `.selo-ok { margin-top: 16px; ... }` | Regra residual do esqueleto colide com `.selo-ok` de `design-system.css` | Remover regra duplicada de `base.css` | Alta |
| V04 | 67 arquivos em `apps/web/src` (459 ocorrências) | `style={{ display: "flex", gap: ..., marginBottom: ... }}` | Estilo inline estático onde cabe classe utilitária/semântica com tokens (5.2 / D2) | Consolidar classes de layout em `design-system.css` (`.stack`, `.linha`, `.grade-2`, `.kpi-grade`, `.cabecalho-secao`, `.link-inline`, `.campo-textarea`) e remover inline estáticos | Alta |
| V05 | `AdminUsuariosTab.tsx:176`, `ImovelFichaPage.tsx:282`, `ContratoFichaPage.tsx:305`, `ImportacaoPage.tsx:156`, `PessoaFichaPage.tsx:519`, `PlacasPage.tsx:517` etc. | `<h2 className="titulo-pagina">` | Múltiplos títulos com tamanho de página (`18 px`) na mesma tela; `03` §3.6 define seção em `14 px` | Usar classe `.titulo-secao` (`14 px`, `font-weight: 600`) | Média |
| V06 | `CobrancasTab.tsx:414,547,608`, `RazaoFechamentoTab.tsx:200`, `ManutencoesTab.tsx:359,385`, `VistoriasTab.tsx:385,441`, `NotasTab.tsx:332`, `TabelasLivresTab.tsx:457`, `ImovelFormPage.tsx:665`, `ContratoFichaPage.tsx:514` | `.cartao` dentro de `.cartao` ou de `Drawer` | Cartão dentro de cartão (5.2) | Trocar por bloco plano `.bloco-sutil` (borda/superfície sem duplicar moldura) | Média |
| V07 | `ImoveisListPage.tsx:143` | `className="kpi-grid"` | Classe `kpi-grid` não existe (`design-system.css` define `.kpi-grade`) | Trocar para `.kpi-grade` | Alta |
| V08 | `ContratosListPage.tsx:147` | `aria-labelledby="titulo-contratos-mod"` | ID não existe quando `aba === "contratos"` | Corrigir referência de `aria-labelledby` | Média |
| V09 | `ImovelFichaPage.tsx:240`, `PlacasPage.tsx:432`, `ContratosListPage.tsx:159`, `ContratoFichaPage.tsx:270`, `FinanceiroPage.tsx:73`, `ComercialPage.tsx:339`, `OperacoesPage.tsx:38`, `ProdutividadePage.tsx:36`, `NegociosPage.tsx:279`, `DashboardsPage.tsx:107` | `<div role="tablist" className="admin-tabs">` | `.admin-tabs`/`.admin-tab-btn` vivem em `nucleo.css` (lazy); em `/financeiro` etc. renderizam como botões nativos sem estilo | Mover estilo para `design-system.css` e extrair componente `BarraAbas` (≥ 3 usos) | Crítica |
| V10 | `apps/web/src/financeiro/FinanceiroPage.tsx:24-28` | `1. 1. Geração mensal:` (captura `financeiro_1280_light.png`) | `<ol>` já numera os itens e as strings repetem `1. `, `2. `... | Remover prefixos numéricos das strings | Alta |
| V11 | `apps/web/src/design/design-system.css:492` + `ImoveisListPage.tsx:180` | `.campo-select` com `width: 100%` dentro de `.lista-filtros` (captura `cadastros_imoveis_1280_dark.png`) | Filtros `<select>` esticam para 100% e empilham verticalmente | Definir `.lista-filtros .campo-select, .lista-filtros .campo-input { width: auto; }` | Alta |

## 3. Código e Comentários (5.3)

| ID | Arquivo:Linha | Trecho | Por que denuncia | Ação proposta | Prioridade |
|---|---|---|---|---|---|
| C01 | `apps/web/src/operacoes/tabs/ManutencoesTab.tsx:56` | `const [orcDesc, setOrcDesc] = useState("")` | Estado sem input no formulário (código morto) | Remover estado não utilizado ou ligar campo se previsto (sem mudar contrato) | Média |
| C02 | `apps/web/src/produtividade/tabs/KanbanTarefasTab.tsx:62-70` | `AbortController` não passado a `carregar()` | Código morto | Simplificar `useEffect` | Baixa |
| C03 | `apps/web/src/design/componentes/KanbanBase.tsx` | 121 linhas | Usado apenas na vitrine `/design`; telas reais usam `KanbanDnd` | Manter só se vitrine exigir ou documentar | Baixa |
| C04 | 16 arquivos `.tsx` > 300 linhas (topo: `PlacasPage.tsx` 829L, `ImovelFormPage.tsx` 818L, `ComercialPage.tsx` 716L, `CobrancasTab.tsx` 675L, `App.tsx` 672L, `PessoaFichaPage.tsx` 623L, `LeadFichaPage.tsx` 571L, `ContratoFichaPage.tsx` 541L, `NegociosPage.tsx` 537L, `GraficosCompartilhados.tsx` 537L, `ContratosListPage.tsx` 522L) | Mistura estado, drawers, abas e marcação | Arquivos longos > 300 linhas (5.3) | Extrair por fronteira natural (abas, drawers, helpers) na Etapa 4 | Média |
| C05 | `ImovelFichaPage.tsx:108,113`, `ShellApp.tsx:293` | `as unknown as` / cast evitável | Casts desnecessários (5.3) | Tipar sem `as unknown as` | Baixa |
| C06 | `ImovelFormPage.tsx:207`, `ImportacaoPage.tsx:98`, `AdminListasCadastrosTab.tsx:103`, `ContratosListPage.tsx:78` | `bruto`, `limpo`, `k`, `v`, `x`, `cRes` | Nomes genéricos/abreviados (5.3) | Renomear para português claro do glossário | Baixa |

## 4. Repositório (5.4)

| ID | Arquivo:Linha | Trecho | Por que denuncia | Ação proposta | Prioridade |
|---|---|---|---|---|---|
| R01 | `README.md:78-80` | `28 páginas operacionais implementadas`, `Notas Tiptap` | Tom de relatório + jargão `Tiptap` | Reescrever seção "O que já está visível no navegador" em voz direta | Média |
| R02 | `docs/progresso/*.md` | Boilerplate repetido, "Estado: Concluída", listas longas de arquivos | Padrão de relatório automático (5.4) | Reescrever `docs/progresso/10-*.md` e resumos em voz curta mantendo modelo `02` §14 | Média |
| R03 | `apps/web/src/*/*.test.tsx` e `e2e/*.spec.ts` | `describe("10.9 — Comercial (funil Kanban, P10 corretor próprio...)")` | Número de etapa, código interno e lista de features no `describe` | Encurtar `describe`/`it` para descrever comportamento, sem alterar asserções | Média |
| R04 | `apps/web/index.html` | Sem `<meta name="description">` nem favicon local | Metadados incompletos | Adicionar meta description curta e favicon SVG local (sem emoji/CDN) | Baixa |
| R05 | Histórico Git e `docs/v6/04_prompt_orquestrador.md` / `docs/pendencias.md` (C9) | Documentos de processo para agente no repo | Apenas reportar em `06-rastros.md` (não reescrever histórico nem editar `docs/v6/`) | Listar em `06-rastros.md` e perguntar ao usuário na Etapa 6 | Baixa |
