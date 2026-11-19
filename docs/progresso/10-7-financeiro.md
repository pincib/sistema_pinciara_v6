# Etapa 10.7 — Financeiro na tela

**Data:** 2026-11-19  
**Estado:** Concluída (`pnpm qualidade` e `pnpm test:e2e` verdes)

## Objetivo
Implementar as telas do módulo Financeiro em `/financeiro`: listagem e geração mensal idempotente de cobranças, drawer de baixa com encargos simulados em tempo real no servidor, detalhes/rubricas e estorno com motivo, fluxo de repasses (autorizar e transferir), despesas com alerta de duplicidade e recorrência, inadimplência nas 6 faixas de aging, régua simulada (sem disparo externo, sempre `simulado`), razão contábil com verificação SHA-256, fechamento mensal (simulação, bloqueios/avisos, fechar e reabertura restrita ao gestor), grade anual editável apenas onde não há cobrança vigente, tabelas de apoio IRRF e feriados para gestor e componente recolhível `ComoFunciona`.

## Arquivos alterados e criados
- `apps/web/src/design/componentes/ComoFunciona.tsx` e `apps/web/src/design/index.ts`: bloco recolhível "Como funciona" que abre na primeira visita e persiste estado por chave em `localStorage`.
- `apps/web/src/financeiro/financeiroApi.ts` e `apps/web/src/financeiro/financeiro.css`: cliente tipado e estilos da grade anual, cards de aging e resumo de encargos.
- `apps/web/src/financeiro/tabs/{CobrancasTab,RepassesTab,DespesasTab,InadimplenciaReguaTab,RazaoFechamentoTab,GradeMensalTab,IrrfFeriadosTab}.tsx` e `apps/web/src/financeiro/FinanceiroPage.tsx`: interface completa do módulo respeitando permissões e perfil gestor.
- `apps/web/src/app/App.tsx` e `apps/web/vite.config.ts`: rota lazy `/financeiro` com `GuardaRota` e chunking manual mantendo chunks enxutos no Vite build.
- `apps/web/src/financeiro/financeiro.test.tsx` e `e2e/financeiro.spec.ts`: cobertura Vitest e E2E Playwright + Axe em claro/escuro a `1280px`.

## Verificação
- `pnpm --filter @pinciara/web build`: chunks lazy e vendor separados sem alertas (`vite v8.3.8`).
- `pnpm test:e2e`: 8 testes aprovados em 7,1s (sem rolagem horizontal e zero violações serious/critical no Axe claro e escuro).
- `pnpm qualidade`: saída `0` (`biome check .` em 494 arquivos, `typecheck`, `packages/shared` 28 testes, `apps/api` 83 testes, `apps/web` 20 testes, `tools` 7 testes e `check:float`).
