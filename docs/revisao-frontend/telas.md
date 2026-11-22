# Telas e Linha de Base — Etapa 0

Data: 2026-11-22 · Branch: `refino-frontend` · Commit base: `7ee18c8` (`refino 0: estado inicial`)

## Resultado dos gates (Regra 4.7) — Linha de base

| Gate | Comando | Resultado | Observação |
|---|---|---|---|
| Lint | `pnpm lint` | PASS | 548 arquivos, 0 erros |
| Typecheck | `pnpm typecheck` | PASS | `shared`, `web`, `api`, `tools` ok |
| Check float | `pnpm check:float` | PASS | 0 violações |
| Build web | `pnpm --filter @pinciara/web build` | PASS | 2.20s, 2860 módulos |
| Testes shared | `pnpm --filter @pinciara/shared test` | PASS | 7 arquivos, 28 testes |
| Testes web | `pnpm --filter @pinciara/web test` | PASS | 16 arquivos, 43 testes |
| Testes tools | `pnpm exec vitest run tools` | FALHA PRÉ-EXISTENTE (ambiente) | 3/4 arquivos (6/6 testes) passaram; `backup-restaurar.test.ts` falhou por `ECONNREFUSED 127.0.0.1:5436` (Docker Desktop/Postgres parado) |
| Testes api | `pnpm --filter @pinciara/api test` | FALHA PRÉ-EXISTENTE (ambiente) | 30 arquivos passaram antes de `ECONNRESET`/`ECONNREFUSED` na porta 5436 (Docker Desktop parado) |
| E2E + Axe | `pnpm test:e2e` | PASS | 20/20 testes verdes em 1.6m (claro e escuro a 1280 px, zero violações Axe graves/moderadas) |

Capturas "antes": `var/refino/antes/` (31 rotas × 2 viewports `1280×800` e `1440×900` × 2 temas claro/escuro = 124 imagens).

## Mapa completo de rotas, abas e estados (Etapa 0)

| Rota | Módulo | Arquivo | Abas | Tipo | Vazio | Carregando | Erro | Sem permissão |
|---|---|---|---|---|---|---|---|---|
| `/login` | Núcleo | `nucleo/LoginPage.tsx` | — | auth | n/a | parcial (`enviando`) | sim | n/a |
| `/trocar-senha` | Núcleo | `nucleo/TrocarSenhaPage.tsx` | — | auth | n/a | parcial (`salvando`) | sim | n/a |
| `/design` | Design | `design/VitrineDesignPage.tsx` | — | vitrine | sim | sim | sim | sim |
| `/design/shell` | Design | `app/App.tsx` | — | vitrine | n/a | n/a | n/a | n/a |
| `/` | Dashboards | `dashboards/InicioPage.tsx` | — | painel | parcial | sim | sim | n/a |
| `/dashboards` | Dashboards | `dashboards/DashboardsPage.tsx` | 3 (`financeiro`, `comercial`, `administrativo`) | painel | sim (gráficos) | sim | sim | sim |
| `/admin` | Núcleo | `nucleo/AdminPage.tsx` | 8 (`usuarios`, `permissoes`, `modulos`, `auditoria`, `campos`, `listas`, `cadastros`, `lixeira`) | painel | sim (`usuarios`, `modulos`, `auditoria`, `campos`, `lixeira`) | sim | sim | sim |
| `/cadastros/imoveis` | Cadastros | `cadastros/ImoveisListPage.tsx` | — | lista | sim (sem ação) | sim | sim | sim (`GuardaRota`) |
| `/cadastros/imoveis/novo` | Cadastros | `cadastros/ImovelFormPage.tsx` | — | formulário | n/a | sim | parcial (banner) | sim (`GuardaRota`) |
| `/cadastros/imoveis/:id/editar` | Cadastros | `cadastros/ImovelFormPage.tsx` | — | formulário | n/a | sim | parcial (banner) | sim (`GuardaRota`) |
| `/cadastros/imoveis/:id` | Cadastros | `cadastros/ImovelFichaPage.tsx` | 10 (`proprietarios`, `contratos`, `placas`, `cobrancas`, `anexos`, `manutencoes`, `vistorias`, `seguros`, `tributos`, `timeline`) | ficha | parcial (`proprietarios` sem vazio) | sim | parcial (abas engolem erro) | sim (`GuardaRota`) |
| `/cadastros/pessoas` | Cadastros | `cadastros/PessoasListPage.tsx` | — | lista | sim (sem ação) | sim | sim | sim (`GuardaRota`) |
| `/cadastros/pessoas/nova` | Cadastros | `cadastros/PessoaFichaPage.tsx` | — | formulário | n/a | sim | parcial | sim (`GuardaRota`) |
| `/cadastros/pessoas/:id` | Cadastros | `cadastros/PessoaFichaPage.tsx` | — | ficha + formulário | parcial | sim | parcial | parcial (`App.tsx:469`) |
| `/cadastros/edificios` | Cadastros | `cadastros/EdificiosPage.tsx` | — | lista + drawer | sim (sem ação) | sim | sim | sim (`GuardaRota`) |
| `/cadastros/placas` | Placas | `placas/PlacasPage.tsx` | 3 (`quadro`, `lista`, `minimos`) | kanban + lista + drawers | **não** (`lista`, `minimos`) | sim | sim | sim (`GuardaRota`) |
| `/cadastros/pendentes` | Cadastros | `cadastros/PendentesPage.tsx` | — | lista | sim | sim | sim | sim (`GuardaRota`) |
| `/cadastros/importacao` | Cadastros | `cadastros/ImportacaoPage.tsx` | 4 etapas | formulário | n/a | **não** | parcial (toast) | sim (`GuardaRota`) |
| `/contratos` | Contratos | `contratos/ContratosListPage.tsx` | 4 (`contratos`, `reajustes`, `garantias`, `modelos`) | lista + drawers | sim (sem ação; `indices` sem vazio) | parcial | parcial | sim (`GuardaRota`) |
| `/contratos/novo` | Contratos | `contratos/ContratoFormPage.tsx` | — | formulário | n/a | **não** | parcial | sim (`GuardaRota`) |
| `/contratos/:id` | Contratos | `contratos/ContratoFichaPage.tsx` | 5 (`prontuario`, `timeline`, `garantias`, `reajustes`, `rescisao`) | ficha | parcial (`timeline`) | sim | sim | sim (`GuardaRota`) |
| `/financeiro` | Financeiro | `financeiro/FinanceiroPage.tsx` | 7 (`cobrancas`, `repasses`, `despesas`, `inadimplencia`, `razao`, `grade`, `apoio`) | painel + listas + drawers | parcial (falta em `apoio`, `fechamentos`, `simulacoes`) | sim | sim | sim (`GuardaRota`) |
| `/conciliacao` | Conciliação | `conciliacao/ConciliacaoPage.tsx` | — | lista + drawers | sim (sem ação) | sim | sim | sim (`GuardaRota`) |
| `/integracoes` | Integrações | `integracoes/IntegracoesPage.tsx` | — | painel | sim | sim | sim | sim (`GuardaRota`) |
| `/comercial` | Comercial | `comercial/ComercialPage.tsx` | 4 (`funil`, `invalidos`, `rodizio`, `modelo`) | kanban + lista + drawers | parcial (falta em `rodizio`) | sim | sim | sim (`GuardaRota`) |
| `/comercial/leads/:id` | Comercial | `comercial/LeadFichaPage.tsx` | 3 (`timeline`, `interacoes`, `followups`) | ficha + drawer | parcial (`<p>` simples) | sim | sim | sim (`GuardaRota`) |
| `/operacoes` | Operações | `operacoes/OperacoesPage.tsx` | 5 (`manutencoes`, `vistorias`, `seguros`, `tributos`, `trocas`) | listas + drawers | sim (todas as 5 abas) | sim | sim | sim (`GuardaRota`) |
| `/produtividade` | Produtividade | `produtividade/ProdutividadePage.tsx` | 4 (`kanban`, `agenda`, `notas`, `tabelas`) | kanban + agenda + editor + lista | sim (`agenda`/`notas`/`tabelas` sem ação) | sim | sim | sim (`GuardaRota`) |
| `/negocios` | Negócios | `negocios/NegociosPage.tsx` | 2 (`bimestral`, `placas`) | kanban + drawer | sim (sem ação) | sim | sim | sim (`GuardaRota`) |
| `/negocios/proprietarios/:id` | Negócios | `negocios/ProprietarioNegociosPainel.tsx` | — | ficha | parcial | sim | sim | sim (`GuardaRota`) |
| `/ajuda` | Ajuda | `ajuda-avisos/AjudaPage.tsx` | — | painel | sim (sem ação) | sim | sim | módulo desligado |
| `/avisos` | Avisos | `ajuda-avisos/AvisosPage.tsx` | — | lista | sim (sem ação) | sim | sim | módulo desligado |
| `*` (fallback) | App | `app/App.tsx` | — | painel | sim | n/a | n/a | n/a |
