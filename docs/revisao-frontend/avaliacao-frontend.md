# Avaliação do Frontend — Plataforma Pinciara v6

Data: 2026-11-23 · Branch: `prompt-avaliacao-frontend` · Escopo: `apps/web`

## Etapa 0 — Linha de base

| Comando | Status | Resumo |
|---|---|---|
| `pnpm --filter @pinciara/web typecheck` | Verde (exit 0) | `tsc --noEmit` sem erros |
| `pnpm --filter @pinciara/web test` | Verde (exit 0) | 16 arquivos, **44 testes passando** (`23.14s`) |
| `pnpm --filter @pinciara/web build` | Verde (exit 0) | `vite build` em `2.33s`; `apps/web/dist` total: **1.811,54 KB** (1.855.017 bytes) |
| `pnpm lint` (inicial) | Vermelho (exit 1) | 3 erros de formatação em `apps/api` (`auth.service.ts`, `seguranca-pentest.spec.ts`, `vistorias.repository.ts`) |
| `pnpm lint` (após autorização e `biome format --write`) | Verde (exit 0) | 552 arquivos, 0 erros |

---

## Etapa 1 — Inventário de rotas (`apps/web/src/app/App.tsx`)

| Rota | Tipo de tela | Arquivo | Bloco/padrão reutilizado |
|---|---|---|---|
| `/design` | Vitrine | `design/VitrineDesignPage.tsx` | Componentes base (1x) |
| `/design/shell` | Vitrine | `app/App.tsx` (`ShellApp`) | `ShellApp` (1x) |
| `/login` | Formulário | `nucleo/LoginPage.tsx` | Formulário simples (2x com TrocarSenha) |
| `/trocar-senha` | Formulário | `nucleo/TrocarSenhaPage.tsx` | Formulário simples (2x) |
| `/` | Dashboard | `dashboards/InicioPage.tsx` | `PeriodoSeletor` + KPIs + Recharts (2x com Dashboards) |
| `/dashboards` | Dashboard | `dashboards/DashboardsPage.tsx` | `BarraAbas` (10x), `PeriodoSeletor` (2x) |
| `/admin` | Lista / Config | `nucleo/AdminPage.tsx` | `BarraAbas` (10x), `TabelaDados` |
| `/cadastros/imoveis` | Lista | `cadastros/ImoveisListPage.tsx` | `PaginaLista` + `TabelaDados` |
| `/cadastros/imoveis/novo`, `:id/editar` | Formulário | `cadastros/ImovelFormPage.tsx` | `FormGrade` + `FormSecao` + `CampoForm` (3x) |
| `/cadastros/imoveis/:id` | Ficha (hub) | `cadastros/ImovelFichaPage.tsx` | `BarraAbas` (10x) |
| `/cadastros/pessoas` | Lista | `cadastros/PessoasListPage.tsx` | `PaginaLista` + `TabelaDados` |
| `/cadastros/pessoas/nova`, `:id` | Ficha / Formulário | `cadastros/PessoaFichaPage.tsx` | `FormGrade` (3x) |
| `/cadastros/edificios` | Lista / Drawer | `cadastros/EdificiosPage.tsx` | `PaginaLista` + `Drawer` |
| `/cadastros/placas` | Kanban / Lista | `placas/PlacasPage.tsx` | `BarraAbas` (10x), `KanbanBase` |
| `/cadastros/pendentes` | Lista | `cadastros/PendentesPage.tsx` | `PaginaLista` + `TabelaDados` |
| `/cadastros/importacao` | Formulário (etapas) | `cadastros/ImportacaoPage.tsx` | Fluxo CSV em etapas (1x) |
| `/contratos` | Lista | `contratos/ContratosListPage.tsx` | `BarraAbas` (10x), `ComoFunciona` (2x) |
| `/contratos/novo` | Formulário | `contratos/ContratoFormPage.tsx` | `FormGrade` (3x) |
| `/contratos/:id` | Ficha | `contratos/ContratoFichaPage.tsx` | `BarraAbas` (10x) |
| `/financeiro` | Lista / Drawer / Grade | `financeiro/FinanceiroPage.tsx` | `BarraAbas` (10x), `ComoFunciona` (2x) |
| `/conciliacao` | Lista / Ação | `conciliacao/ConciliacaoPage.tsx` | `TabelaDados` + `Drawer` |
| `/integracoes` | Lista (status) | `integracoes/IntegracoesPage.tsx` | `FaixaDesligado` |
| `/comercial` | Kanban / Lista | `comercial/ComercialPage.tsx` | `BarraAbas` (10x), `KanbanDnd` |
| `/comercial/leads/:id` | Ficha | `comercial/LeadFichaPage.tsx` | `BarraAbas` + `Drawer` |
| `/operacoes` | Lista / Drawer | `operacoes/OperacoesPage.tsx` | `BarraAbas` (10x) |
| `/produtividade` | Kanban / Agenda / Notas / Tabelas | `produtividade/ProdutividadePage.tsx` | `BarraAbas` (10x), `KanbanDnd`, Tiptap |
| `/negocios` | Kanban | `negocios/NegociosPage.tsx` | `BarraAbas` (10x), `KanbanDnd` |
| `/negocios/proprietarios/:id` | Ficha | `negocios/ProprietarioNegociosPainel.tsx` | Ficha + link `wa.me` |
| `/ajuda` | Guia | `ajuda-avisos/AjudaPage.tsx` | Fluxo e glossário (1x) |
| `/avisos` | Lista | `ajuda-avisos/AvisosPage.tsx` | Lista de avisos (1x) |

---

## Etapa 2 — Avaliação (achados com evidência)

| # | Onde | O que | Severidade | Evidência |
|---|---|---|---|---|
| 1 | `apps/web/src/shell/SinoAvisos.tsx:141` | Link "Ver todos os avisos e preferências" aponta para `/ajuda?aba=avisos` em vez da rota real `/avisos`. | `bloqueia uso` | `to="/ajuda?aba=avisos"` enquanto `App.tsx:516` define `path="/avisos"`. |
| 2 | `apps/web/src/cadastros/PessoaFichaPage.tsx:312-318, 555` | Na rota `/cadastros/pessoas/:id` (`acao="ler"`), botão "Salvar alterações" e formulário de avaliação de prestador ficam ativos sem permissão `cadastros.escrever`. | `confuso` | `FormGrade` renderiza botão submit sem checar `podeEscrever`; `registrarAvaliacao` não checa `podeEscrever`. |
| 3 | `LeadFichaPage.tsx:509`, `ManutencoesTab.tsx:427,440`, `VistoriasTab.tsx:244`, `KanbanTarefasTab.tsx:326`, `NotasTab.tsx:345`, `TabelasLivresTab.tsx:251` | Promises `.then()` sem `.catch()` em ações de UI geram rejeição silenciosa sem aviso ao usuário em caso de falha da API. | `confuso` | Chamadas `void api(...).then(...)` sem tratamento de erro nem toast. |
| 4 | `apps/web/src/dashboards/InicioPage.tsx:66` | Título usa saudação `"Bem-vindo, {nome}"`, proibida por `CARACTERISTICAS-FRONTEND.md` §6 e `08` §2. | `cosmético` | `<h1 id="titulo-inicio">Bem-vindo, {sessao.usuario.nome}</h1>` |
| 5 | `apps/web/src/design/base.css:50, 107` | `.skip-link` e `.btn-nav` usam `border-radius: 6px` em vez de `var(--radius)` (8 px), contrariando decisão #2 de `CARACTERISTICAS-FRONTEND.md`. | `cosmético` | `border-radius: 6px;` nas linhas 50 e 107. |

### Segurança (Etapa 4 pré-verificada)

- `dangerouslySetInnerHTML`: **0 ocorrências** em `apps/web/src`.
- `window.open`: 1 ocorrência (`LeadFichaPage.tsx:104`), já com `"_blank", "noopener,noreferrer"`.
- `href` vindo de dado: 1 ocorrência externa (`ProprietarioNegociosPainel.tsx:323`, `href={linkWa.url}`), já com `target="_blank" rel="noopener noreferrer"`; adicionar guarda de protocolo `https://` por defesa em profundidade.
- `localStorage`: apenas tema (`pinciara:tema`) e estado recolhido do guia (`pinciara:ajuda-vista:*`) — nenhum dado sensível.
