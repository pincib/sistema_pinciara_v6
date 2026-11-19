# Etapa 10.9 — Comercial na tela

**Data:** 2026-11-19  
**Estado:** Concluída (`pnpm qualidade` e `pnpm test:e2e` verdes)

## Objetivo
Implementar as telas do módulo Comercial em `/comercial` e `/comercial/leads/:id`: funil Kanban de 7 etapas com `KanbanDnd` (arraste e `<select>` acessível), controle de propriedade P10 (corretor visualiza todos os leads mas só edita/move os próprios, salvo permissão `gerenciar`), movimentação para `perdido` exigindo motivo e detalhe >= 3 caracteres, fila de contatos inválidos com botão `Corrigir`, painel de rodízio e SLA com contagem restante de 1h, modelo editável/versionado de WhatsApp com restauração ao original, e ficha do lead com linha do tempo, interações, follow-ups, reatribuição e abertura de `wa.me` sem disparo automático perguntando ao usuário se registra o contato.

## Arquivos alterados e criados
- `apps/web/src/comercial/comercialApi.ts`: cliente tipado de leads, etapas/perda/reativação, correção, interações, follow-ups, reatribuição, rodízio/SLA, WhatsApp link e modelo, e helper `podeEditarLead` alinhado à `LeadPolicy`.
- `apps/web/src/comercial/ComercialPage.tsx`: abas `Funil (Kanban)`, `Contatos inválidos`, `Rodízio e SLA` e `Modelo WhatsApp`.
- `apps/web/src/comercial/LeadFichaPage.tsx`: ficha do lead com timeline, interações, follow-ups, link `wa.me` seguido de prompt para registro + follow-up sugerido e reatribuição pelo gestor.
- `apps/web/src/app/App.tsx`: rotas lazy `/comercial` e `/comercial/leads/:id` com `GuardaRota` e migalhas.
- `apps/web/src/comercial/comercial.test.tsx` e `e2e/comercial.spec.ts`: testes Vitest e E2E Playwright + Axe em claro/escuro a `1280px`.

## Verificação
- `pnpm --filter @pinciara/web build`: chunks lazy gerados sem avisos (`ComercialPage`, `LeadFichaPage`, `comercialApi`).
- `pnpm test:e2e`: 10 testes aprovados em 8,3s (sem rolagem horizontal e zero violações serious/critical no Axe claro e escuro).
- `pnpm qualidade`: saída `0` (`biome check .` em 503 arquivos, `typecheck`, `packages/shared` 28 testes, `apps/api` 83 testes, `apps/web` 25 testes, `tools` 7 testes e `check:float`).
