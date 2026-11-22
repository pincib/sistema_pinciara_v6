# Etapa 0 — Linha de Base [Audit]

**Data:** 2026-11-22 | **Branch:** `master` | **HEAD:** `3908e57` (`etapa 11.1: E2E dos fluxos críticos`)

## Estado do Git
Árvore **suja** (trabalho em andamento da etapa `11.2` + `docs/v6/` aninhado conforme P20):
- Modificados: `apps/web/src/design/componentes/CartaoKpi.tsx`, `apps/web/src/design/design-system.css`, `apps/web/src/design/tokens.css`, `apps/web/src/negocios/ProprietarioNegociosPainel.tsx`, `docs/prompts/05_prompt_code_review_audit.md`, `docs/prompts/06_prompt_refino_frontend.md`.
- Não rastreados: `docs/v6/` (repositório Git aninhado, P20), `e2e/acessibilidade-rotas.spec.ts`.

## Métricas de código
- `apps/api/src`: **221 arquivos, 32.423 linhas** (8 arquivos > 500 linhas: `leads.repository.ts` 1105, `pessoas.repository.ts` 784, `leads.service.ts` 715, `atualizacao-bimestral.service.ts` 653, `imoveis.repository.ts` 645, `kanban.service.ts` 637, `importacoes.service.ts` 556, `manutencoes.service.ts` 554).
- `apps/web/src`: **115 arquivos, 29.661 linhas** (13 arquivos > 500 linhas: `PlacasPage.tsx` 795, `ImovelFormPage.tsx` 782, `ComercialPage.tsx` 689, `CobrancasTab.tsx` 648, `App.tsx` 643, `PessoaFichaPage.tsx` 595, `design-system.css` 560, `financeiro.test.tsx` 553, `LeadFichaPage.tsx` 544, `ContratoFichaPage.tsx` 517, `GraficosCompartilhados.tsx` 516, `NegociosPage.tsx` 509, `ContratosListPage.tsx` 507).
- `packages/shared/src`: **32 arquivos, 3.795 linhas** (0 arquivos > 500 linhas).

## Comandos rodados

| Comando | Resultado | Detalhes | Tempo |
|---|---|---|---|
| `pnpm lint` | **PASS** (exit 0) | 0 erros | 1,60 s |
| `pnpm typecheck` | **PASS** (exit 0) | `shared`, `api`, `web` sem erros | 6,92 s |
| `pnpm check:float` | **PASS** (exit 0) | 0 violações | 0,48 s |
| `pnpm --filter @pinciara/web build` | **PASS** (exit 0) | 2860 módulos; maiores chunks: `vendor-recharts` 427 kB (gzip 120 kB), `vendor-tiptap` 401 kB (gzip 127 kB), `vendor-react` 250 kB (gzip 80 kB), `index` 168 kB (gzip 45 kB) | 4,00 s |
| `pnpm audit --prod` | **WARN** (exit 1) | 1 vulnerabilidade moderada: `uuid <11.1.1` via `apps/api > exceljs > uuid` (GHSA-w5hq-g745-h8pq) | 0,93 s |
| `pnpm test` | **PASS** (exit 0) | 96 arquivos, 160 testes (`shared` 28, `api` 83, `web` 42, `tools` 7) | 311,50 s |
| `pnpm test:e2e` | **PASS** (exit 0) | 20 testes Playwright (incl. `acessibilidade-rotas.spec.ts`) | 88,54 s |
