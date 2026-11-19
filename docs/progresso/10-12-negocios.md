# Etapa 10.12 — Negócios na tela

**Data:** 2026-11-19  
**Estado:** Concluída (`pnpm qualidade` e `pnpm test:e2e` verdes)

## Objetivo
Implementar o módulo de Negócios em `/negocios` e `/negocios/proprietarios/:id`: quadro bimestral em 4 colunas (`Atualizar`, `Contatado`, `Atualizado`, `Retirado`) com contadores, barra de progresso em pontos-base sem float, gestão de ciclo pelo gestor, filtros por proprietário/situação, recarga automática com aviso em conflito `409`, confirmação explícita mostrando o impacto em imóveis ativos ao mover para `Retirado`, painel/página do proprietário com reativação individual de imóveis inativos e fluxo WhatsApp manual (`wa.me` + modelo versionado), além da aba integrada com o quadro de 5 colunas de placas.

## Arquivos alterados e criados
- `apps/web/src/negocios/negociosApi.ts`: cliente tipado das rotas `/negocios/*`.
- `apps/web/src/negocios/ProprietarioNegociosPainel.tsx`: painel reutilizável (Drawer e página `/negocios/proprietarios/:id`) com reativação 1 a 1, edição de modelo, geração de link `wa.me` e sugestão de mover para `Contatado`.
- `apps/web/src/negocios/NegociosPage.tsx`: quadro bimestral, barra de progresso, confirmação de retirada, conflito `409` e aba `Quadro de placas` reaproveitando `PlacasPage`.
- `apps/web/src/placas/PlacasPage.tsx`: suporte à prop `ocultaCabecalho` e `minWidth: 0` para composição sem rolagem horizontal.
- `apps/web/src/design/componentes/{KanbanDnd,KanbanBase}.tsx` e `apps/web/src/design/design-system.css`: `tabIndex={0}` em regiões roláveis de Kanban (WCAG `scrollable-region-focusable`) e limitação de largura sem estouro.
- `apps/web/src/app/App.tsx`: rotas lazy `/negocios` e `/negocios/proprietarios/:id` com migalhas.
- `apps/web/src/test-setup.ts`, `apps/web/src/negocios/negocios.test.tsx` e `e2e/negocios.spec.ts`: timeout seguro para rotas lazy em paralelo, testes Vitest (4 testes) e E2E Playwright + Axe claro/escuro em `1280px`.

## Verificação
- `pnpm test:e2e`: 13 testes aprovados em 12,4s (sem rolagem horizontal e zero violações serious/critical no Axe claro e escuro).
- `pnpm qualidade`: saída `0` (`biome check .` em 525 arquivos, `typecheck`, `packages/shared` 28 testes, `apps/api` verde, `apps/web` 36 testes, `tools` 7 testes e `check:float`).
