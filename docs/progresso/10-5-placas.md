# Etapa 10.5 — Placas e quadro de placas

**Data:** 2026-11-19  
**Estado:** Concluída (`pnpm qualidade` e `pnpm test:e2e` verdes)

## Objetivo
Implementar a tela `/cadastros/placas` completa: listagem, criação e edição com dimensões em centímetros, quadro Kanban de 5 colunas (`Mínimo`, `Estoque`, `À Fazer`, `Utilizadas`, `Manutenção`) via `@dnd-kit/core` com alternativa por teclado/select, recarga automática em conflito `409`, gerenciamento de estoque mínimo, botão `"Criar faltantes"` e histórico append-only de movimentações.

## Arquivos alterados e criados
- `apps/web/package.json`: adição de `@dnd-kit/core` e `@dnd-kit/sortable`.
- `apps/web/src/design/componentes/KanbanDnd.tsx` e `apps/web/src/design/index.ts`: componente Kanban reutilizável com arraste por ponteiro/teclado e seletor acessível de coluna por cartão.
- `apps/web/src/placas/placasApi.ts`: cliente tipado de placas, quadro de 5 colunas (`/negocios/placas/quadro`), movimentação, movimentos, mínimos e criação de faltantes.
- `apps/web/src/placas/PlacasPage.tsx`: abas `Quadro de placas`, `Lista de placas` e `Mínimos`; vínculo obrigatório de imóvel ao mover para `Utilizadas`; recarga automática em conflito `409`; drawer de formulário em `cm` e histórico de movimentos.
- `apps/web/src/app/App.tsx`: registro da rota `/cadastros/placas` com guarda de módulo e migalha.
- `apps/web/src/placas/placas.test.tsx` e `e2e/placas.spec.ts`: testes Vitest e Playwright E2E com Axe nos dois temas em `1280px`.

## Verificação
- `pnpm --filter @pinciara/web build`: build com chunk lazy `PlacasPage` (14.52 kB).
- `pnpm test:e2e`: 6 testes aprovados em 6,6s (zero violações serious/critical no Axe claro e escuro).
- `pnpm qualidade`: saída `0` (`biome check .` em 475 arquivos, `typecheck`, `packages/shared` 28 testes, `apps/api` 83 testes, `apps/web` 14 testes, `tools` 7 testes e `check:float`).
