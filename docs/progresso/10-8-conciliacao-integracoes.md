# Etapa 10.8 — Conciliação e integrações (status)

**Data:** 2026-11-19  
**Estado:** Concluída (`pnpm qualidade` e `pnpm test:e2e` verdes)

## Objetivo
Implementar a tela de Conciliação Bancária (`/conciliacao`) para envio de retorno CNAB 240/CNAB 400/OFX, classificação das ocorrências (`liquidado`, `duplicado`, `nao_localizado`, `divergente`, `ignorado`, `resolvido`) e resolução com justificativa mínima de 5 caracteres na auditoria, além do painel de Integrações Externas (`/integracoes` e aba em `/admin`) exibindo selo `Desligado` e motivo curto sem afirmar envio externo.

## Arquivos alterados e criados
- `apps/web/src/conciliacao/ConciliacaoPage.tsx`: upload/leitura local de arquivos `.ret`/`.txt`/`.cnab`/`.ofx`, filtros de arquivo e status, listagem dos lotes e resolução de ocorrências divergentes/duplicadas/não localizadas exigindo justificativa.
- `apps/web/src/integracoes/IntegracoesPage.tsx`: `IntegracoesPainel` e `IntegracoesPage` restrita ao perfil gestor, listando os conectores com `FaixaDesligado` e botão de verificação retornando estado desligado.
- `apps/web/src/financeiro/FinanceiroPage.tsx` e `apps/web/src/nucleo/AdminPage.tsx`: atalho para `/conciliacao` no Financeiro e aba `Integrações` na Administração.
- `apps/web/src/app/App.tsx`: rotas lazy `/conciliacao` e `/integracoes` com `GuardaRota` e migalhas.
- `apps/web/src/conciliacao/conciliacao.test.tsx` e `e2e/conciliacao.spec.ts`: cobertura Vitest e E2E Playwright + Axe em claro/escuro a `1280px`.

## Verificação
- `pnpm --filter @pinciara/web build`: chunks lazy gerados sem avisos (`ConciliacaoPage`, `IntegracoesPage`).
- `pnpm test:e2e`: 9 testes aprovados em 7,8s (sem rolagem horizontal e zero violações serious/critical no Axe claro e escuro).
- `pnpm qualidade`: saída `0` (`biome check .` em 498 arquivos, `typecheck`, `packages/shared` 28 testes, `apps/api` 83 testes, `apps/web` 22 testes, `tools` 7 testes e `check:float`).
