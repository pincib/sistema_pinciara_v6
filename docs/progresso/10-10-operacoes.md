# Etapa 10.10 — Operações na tela

**Data:** 2026-11-19  
**Estado:** Concluída (`pnpm qualidade` e `pnpm test:e2e` verdes)

## Objetivo
Implementar todas as abas do módulo de Operações em `/operacoes`: chamados de manutenção com sinalização de recorrência, orçamentos e bloqueio acima do teto automático (`R$ 500,00`) exigindo aprovação do proprietário com justificativa; vistorias com itens por cômodo, emissão com contagem regressiva de 5 dias corridos para contestação e comparativo de degradação entrada vs saída; seguros com faixa de apólices a vencer em 30 dias e registro de sinistros; tributos com parcelamento de IPTU e download CSV (`;`); e trocas de titularidade exigindo justificativa ao indeferir.

## Arquivos alterados e criados
- `apps/web/src/operacoes/operacoesApi.ts`: cliente tipado de manutenções, vistorias/comparar, seguros D-30/sinistros, tributos/IPTU/CSV e trocas de titularidade.
- `apps/web/src/operacoes/tabs/{ManutencoesTab,VistoriasTab,SegurosTab,TributosTab,TrocasTab}.tsx` e `apps/web/src/operacoes/OperacoesPage.tsx`: interface completa de Operações respeitando permissões.
- `apps/web/src/app/App.tsx`: rota lazy `/operacoes` com `GuardaRota` e migalha `Operações`.
- `apps/web/src/operacoes/operacoes.test.tsx` e `e2e/operacoes.spec.ts`: cobertura Vitest e E2E Playwright + Axe em claro/escuro a `1280px`.

## Verificação
- `pnpm --filter @pinciara/web build`: chunks lazy gerados sem avisos (`OperacoesPage` 33,34 kB).
- `pnpm test:e2e`: 11 testes aprovados em 8,7s (sem rolagem horizontal e zero violações serious/critical no Axe claro e escuro).
- `pnpm qualidade`: saída `0` (`biome check .` em 512 arquivos, `typecheck`, `packages/shared` 28 testes, `apps/api` 83 testes, `apps/web` 28 testes, `tools` 7 testes e `check:float`).
