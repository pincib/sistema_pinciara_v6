# Relatório de Refino do Frontend — Plataforma Pinciara v6

Data: 2026-11-22 · Branch: `refino-frontend` · Base: `7ee18c8` (`refino 0: estado inicial`)

## 1. Resultado

Etapas 0 a 7 concluídas na branch `refino-frontend` sem alterar `apps/api`, `packages/shared`, tokens visuais ou dependências.
Foram removidos jargões técnicos, códigos internos (`P2`, `P11`, `PRD`), travessões longos em frases de interface, sombras pesadas e classes CSS inexistentes (`.pagina-titulo`, `.kpi-grid`, `.admin-tabs` fora de `/admin`).
Criado o componente acessível `BarraAbas` com navegação por teclado (`ArrowLeft`/`ArrowRight`/`Home`/`End`), aplicados estados vazios faltantes e higienizados `README.md`, `index.html`, descrições de teste e `docs/progresso/10-*.md`.
Gates verdes no escopo frontend e compartilhado: `pnpm lint` (550 arquivos, 0 erros/avisos), `pnpm typecheck`, `pnpm check:float`, `packages/shared` (28/28), `apps/web` (44/44), build web (`1.23s`) e `pnpm test:e2e` (20/20 com Axe claro e escuro em todas as 31 rotas).
Única ressalva de ambiente pré-existente: Docker Desktop / PostgreSQL local (porta 5436) parado, impedindo execução da suíte de integração `apps/api` e `tools/backup-restaurar.test.ts` (sem relação com as alterações do frontend).

## 2. Contagens antes e depois (Detectores da seção 5.5)

| Detector | Antes (bruto / real) | Depois (bruto / real) | Observação |
|---|---:|---:|---|
| D1 — Emoji e símbolos proibidos | 1 / 0 | 1 / 0 | Único match é o próprio teste anti-emoji em `componentes.test.tsx` |
| D2 — Estilo inline (`style={{`) | 459 / ~445 | 445 / ~430 | Redução focada em `PaginaLista`, cabeçalhos, grades de dashboard, login/troca de senha e blocos sutis |
| D3 — Cor literal fora dos tokens | 3 / 0 | 3 / 0 | Apenas `tema.test.tsx` validando tokens CSS |
| D4 — Efeitos decorativos (`box-shadow` etc.) | 4 / 4 | **0 / 0** | Removidos todos os `box-shadow` pesados em `shell.css` (3) e `nucleo.css` (1) |
| D5 — Comentários narrativos | 0 / 0 | 0 / 0 | Limpo |
| D6 — Códigos internos (`P1..P19`, `etapa 10.x`) | 6 / 4 | 3 / **0 em UI** | Removidos `P11`, `P2`, `P10`, `10.x`; restam 1 fixture de resposta do backend em `financeiro.test.tsx:363` e 2 URLs `Ol%C3%A1` |
| D7 — Tom genérico / propaganda | 0 / 0 | 0 / 0 | Limpo |
| D8 — Placeholder óbvio / vazio genérico | 9 / 8 | **0 / 0** | Todos os estados vazios reescritos com orientação clara e ação quando aplicável |
| D9 — Jargão técnico em `.tsx` (não-teste) | 29 / 8 | 14 / **0 em UI** | Removidos `Tiptap`, `feed ICS`, `backend`, `no servidor`, `in-app`, `append-only`, `dry-run`, `inline`, `PRD`; restam apenas identificadores internos `payload` e import `@tiptap` |
| D10 — Travessão longo (`—`) em `.tsx` (não-teste) | 60 / ~35 | **0 / 0** | Substituído por `:`, `·` ou `até` em toda interface |
| D11 — Resíduos (`console.log`, `TODO`, `any`) | 2 / 0 | 2 / 0 | 2 falsos positivos (`METODOS_MUTACAO` casa com `TODO`) |

**Comparação de chunks do build (`apps/web/dist`):**
- `index.css`: `19.02 kB` (gzip `4.06 kB`) → `20.40 kB` (gzip `4.38 kB`) — acréscimo de `0.32 kB` gzip pela consolidação global de `.tabs-barra`, `.bloco-sutil` e utilitários.
- `AdminPage.js`: `32.33 kB` → `31.98 kB`; `FinanceiroPage.js`: `44.80 kB` → `44.53 kB`; `DashboardsPage.js`: `4.76 kB` → `4.36 kB`; `index.js`: `169.16 kB` → `169.56 kB` (`+0.19 kB` gzip com `BarraAbas`).

**Integridade de contrato e dependências:**
- `git diff 7ee18c8..HEAD -- apps/api packages/shared`: **vazio**.
- `git diff 7ee18c8..HEAD -- apps/web/package.json pnpm-lock.yaml`: **vazio**.

## 3. O que mudou por categoria

- **Texto (commit `refino 2`):** tratamento unificado para impessoal (`LoginPage`, `TrocarSenhaPage`, `LeadFichaPage`, `App.tsx`); subtítulos que listavam abas/funcionalidades removidos (`AdminPage`, `ImoveisListPage`, `PessoasListPage`, `ContratosListPage`, `FinanceiroPage`, `ComercialPage`, `OperacoesPage`, `ProdutividadePage`, `NegociosPage`, `DashboardsPage`, `AjudaPage`, `PlacasPage`); jargões e códigos internos removidos (`P2`, `P11`, `PRD`, `Tiptap`, `ICS`, `backend`, `no servidor`, `in-app`, `append-only`, `dry-run`, `inline`, `pipeline`); ortografia corrigida (`A fazer`, `m²`, `Disponível`); numeração duplicada `1. 1.` corrigida em `ComoFunciona` (`FinanceiroPage` e `ContratosListPage`).
- **Visual e Layout (commits `refino 3` e `refino 7`):** corrigidas 7 páginas com classes inexistentes `.pagina-cabecalho`/`.pagina-titulo`/`.pagina-subtitulo` (antes renderizavam `<h1>` em `2em` sem estilo); corrigido `.kpi-grid` → `.kpi-grade` em `ImoveisListPage`; movidos estilos de abas para `design-system.css` em linha única rolável com indicador inferior de 3 px via `::after` (WCAG 1.4.1); extraído `BarraAbas` (10 telas); corrigida largura de `<select>` dentro de `.lista-filtros`; estilização automática de controles dentro de `CampoForm`; removidos todos os `box-shadow` pesados e `.selo-ok` duplicado em `base.css`; trocados cartões aninhados por `.bloco-sutil`.
- **Código e Acessibilidade (commits `refino 4` e `refino 5`):** extraído `apps/web/src/shell/migalhasRota.ts` de `App.tsx` (-101 linhas em `App.tsx`); removido estado morto `orcDesc` em `ManutencoesTab.tsx` e `AbortController` sem uso em `KanbanTarefasTab.tsx`; adicionados estados vazios em `IntegracoesPage`, `VistoriasTab`, `AdminUsuariosTab` e `AdminModulosTab`; adicionado teste unitário de navegação por teclado do `BarraAbas` em `componentes.test.tsx`.
- **Repositório (commit `refino 6`):** atualizada seção "O que está disponível no navegador" em `README.md`; adicionada `<meta name="description">` em `apps/web/index.html`; higienizados `describe(...)` em 26 arquivos de teste (removendo `10.x`, `11.2`, `P10`, `Tiptap`, `ICS`, sem alterar asserções); removido boilerplate repetido em `docs/progresso/10-*.md` e atualizado `docs/progresso/fase-10-resumo.md`.

## 4. Mudanças de layout por módulo

Resumo de `docs/revisao-frontend/03-layout.md`:
- **Design System / Shell / Núcleo:** remoção de sombras pesadas e `.selo-ok` duplicado; `BarraAbas` adotado em `AdminPage`; utilitários de layout na escala de 4 px; `LoginPage` e `TrocarSenhaPage` sem estilos inline de espaçamento.
- **Cadastros e Placas:** `ImoveisListPage` com `.kpi-grade` horizontal e filtros em linha; `ImovelFichaPage` e `PlacasPage` com `BarraAbas`; `ImovelFormPage` sem cartão aninhado em proprietários.
- **Contratos:** `ContratosListPage` com `aria-label` válido, `BarraAbas` e passos do guia sem numeração duplicada; `ContratoFichaPage` com `BarraAbas` e `.bloco-sutil` na simulação de rescisão.
- **Financeiro, Conciliação e Integrações:** cabeçalhos padronizados com `.lista-cabecalho`/`.titulo-pagina`; `FinanceiroPage` com `BarraAbas` estilizado globalmente; `CobrancasTab` com `.bloco-sutil` no drawer de baixa; inputs de `CampoForm` estilizados uniformemente.
- **Comercial, Operações, Produtividade, Negócios e Dashboards:** cabeçalhos padronizados; `BarraAbas` em `OperacoesPage`, `ProdutividadePage`, `NegociosPage` e `DashboardsPage`; `.grade-dashboard` em `DashboardsPage`.

## 5. Testes alterados e por quê

Detalhe completo em `docs/revisao-frontend/testes-alterados.md`:
- **9 ajustes de texto em asserções (Etapa 2):** atualizados para refletir exatamente os novos textos sem jargão/travessão/crase incorreta (`componentes.test.tsx`, `comercial.test.tsx`, `cadastros.test.tsx`, `placas.test.tsx`, `produtividade.test.tsx`, `e2e/cadastros.spec.ts`, `e2e/comercial.spec.ts`, `e2e/esqueleto-desktop.spec.ts`, `e2e/placas.spec.ts`). Nenhuma asserção enfraquecida ou removida.
- **1 teste novo (Etapa 5):** navegação por teclado (`ArrowRight`, `ArrowLeft`, `Home`, `End`, `aria-selected`, roving `tabIndex`) de `BarraAbas` em `componentes.test.tsx`.
- **26 rótulos `describe(...)` (Etapa 6):** removidos números de etapa e códigos internos, sem alterar corpo ou asserções.

## 6. Achados fora do escopo (não alterados)

Registrados em `docs/revisao-frontend/achados-fora-do-escopo.md`:
1. Docker Desktop / PostgreSQL local (porta 5436) parado no ambiente durante a execução (`apps/api` e `tools/backup-restaurar.test.ts`).
2. `apps/web/src/shell/SinoAvisos.tsx:141`: link aponta para `/ajuda?aba=avisos` em vez de `/avisos`.
3. `apps/web/src/cadastros/PessoaFichaPage.tsx:314`: botão Salvar permanece ativo na rota `/cadastros/pessoas/:id` para usuário com permissão apenas de leitura.
4. Promises `.then()` sem `.catch()` em `LeadFichaPage.tsx:509`, `ManutencoesTab.tsx:430,443`, `VistoriasTab.tsx:231`, `KanbanTarefasTab.tsx:332`, `NotasTab.tsx:345`, `TabelasLivresTab.tsx:251`.
5. `ComercialPage.tsx:106-118`: dispara 7 requisições simultâneas na abertura da tela mesmo na aba Funil.

## 7. Decisões que ficam para o usuário

Registradas em `docs/revisao-frontend/06-rastros.md`:
- **Histórico de commits e trailers:** todos os commits das fases 0–11 já seguem `etapa <id>: <título>` e há **0** trailers `Co-Authored-By`. Nenhuma ação necessária.
- **Documentos de processo para agente no repositório:** `docs/v6/04_prompt_orquestrador.md`, `docs/pendencias.md` (nota `C9`), `docs/prompts/` e `docs/revisao/`. Decidir se permanecem como registro histórico no repo privado ou se serão removidos em commit dedicado.
- **Dependências das fontes da seção 3.1:** nenhuma dependência foi instalada (as fontes sugerem Tailwind/shadcn/Motion/cmdk, dispensados em favor dos componentes locais).

## 8. Pendências e riscos

- **Não verificado:** suíte de integração `apps/api` e `tools/backup-restaurar.test.ts` devido ao PostgreSQL local (porta 5436) indisponível; recomenda-se subir o container (`docker compose up -d postgres`) e rodar `pnpm qualidade` completo antes de mesclar `refino-frontend` em `master`.
- **Escopo enxuto aplicado conforme decisão 4:** estilos inline restantes (~430, majoritariamente layouts locais em tabs secundárias e estilos dinâmicos) e arquivos > 300 linhas sem fronteira crítica foram mantidos para evitar churn desnecessário.
- Capturas visuais comparativas disponíveis em `var/refino/antes/` (124 imagens) e `var/refino/depois/` (124 imagens).

## 9. Referências consultadas

Resumo de `docs/revisao-frontend/referencias.md`:
- **`https://bklit.com/docs/components`** (KPIs, gráficos e painéis): aproveitada a hierarquia limpa de cartões e cabeçalho de gráfico com alternância para tabela e exportação CSV; descartados gradientes, sombras e dependências de registro externo.
- **`https://ui.watermelon.sh/home`** (tabelas, filtros, formulários, drawers, toasts, kanban, árvore): aproveitada a densidade de filtros em linha, cabeçalho fixo de tabela, drawers com `<dialog>` nativo e kanban com alternativa por teclado; descartadas animações Motion e dependências Tailwind/shadcn.
- **`https://21st.dev/community/components`** (abas, diálogos de confirmação, estados vazios, busca Ctrl+K): aproveitada a estrutura de abas horizontais em linha única com foco por teclado e estados vazios orientados a ação; descartadas ilustrações decorativas, backdrop blur e `cmdk`.
