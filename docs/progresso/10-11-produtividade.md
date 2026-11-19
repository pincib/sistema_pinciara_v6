# Etapa 10.11 — Produtividade na tela

**Data:** 2026-11-19  
**Estado:** Concluída (`pnpm qualidade` e `pnpm test:e2e` verdes)

## Objetivo
Entregar a interface completa de Produtividade em `/produtividade`, com Kanban de tarefas operável por teclado e arrastar-e-soltar, agenda semanal/mensal/diária com controle de visibilidade e feed ICS revogável, editor de notas em blocos Tiptap (ProseMirror JSON) com árvore hierárquica, histórico de versões e lixeira, além de tabelas livres dinâmicas com prévia de importação e exportação CSV.

## Arquivos alterados e criados
- `apps/web/package.json` e `apps/web/vite.config.ts`: adição de `@tiptap/react`, `@tiptap/starter-kit` e `@tiptap/pm` com chunk dedicado `vendor-tiptap`.
- `apps/web/src/produtividade/produtividadeApi.ts`: cliente tipado para `/kanban/*`, `/agenda/*`, `/notas/*` e `/tabelas-livres/*`.
- `apps/web/src/produtividade/tabs/{KanbanTarefasTab,AgendaTab,NotasTab,TabelasLivresTab}.tsx` e `apps/web/src/produtividade/ProdutividadePage.tsx`: interface completa com 4 abas e estados explícitos.
- `apps/web/src/app/App.tsx`: rota lazy `/produtividade` protegida por `GuardaRota` e migalha `Produtividade`.
- `apps/web/src/produtividade/produtividade.test.tsx` e `e2e/produtividade.spec.ts`: cobertura Vitest (4 testes) e E2E Playwright + Axe em claro/escuro a `1280px`.

## Verificação
- `pnpm test:e2e`: 12 testes aprovados em 8,3s (sem rolagem horizontal e zero violações serious/critical no Axe claro e escuro).
- `pnpm qualidade`: saída `0` (`biome check .` em 520 arquivos, `typecheck`, `packages/shared` 28 testes, `apps/api` verde, `apps/web` 32 testes, `tools` 7 testes e `check:float`).
