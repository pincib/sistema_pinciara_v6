# Etapa 10.14 — Ajuda e avisos na tela

**Data:** 2026-11-19  
**Estado:** Concluída (`pnpm qualidade` e `pnpm test:e2e` verdes)

## Objetivo
Entregar as páginas `/ajuda` ("Guia: do contrato ao repasse" com diagrama, responsável por etapa, marcações de leitura, exemplo numérico idêntico ao backend e glossário filtrável) e `/avisos` (listagem paginada, filtro por lido/não lido, marcação individual/lote, link direto e preferência de exibição no sino sincronizada com a barra superior), além da ajuda recolhível `ComoFunciona` nas telas de Contratos e Financeiro com persistência de estado em `localStorage`.

## Arquivos alterados e criados
- `apps/web/src/ajuda-avisos/ajudaAvisosApi.ts`: cliente tipado das rotas `/ajuda/*` e `/avisos/*`.
- `apps/web/src/ajuda-avisos/AjudaPage.tsx`: guia completo consumindo `GET /ajuda/guia` e `PUT /ajuda/marcas/:bloco`.
- `apps/web/src/ajuda-avisos/AvisosPage.tsx`: centro de avisos e preferência de sino.
- `apps/web/src/contratos/ContratosListPage.tsx`: adição de `<ComoFunciona chaveArmazenamento="contratos" ... />` complementar ao já existente em `FinanceiroPage.tsx`.
- `apps/web/src/app/App.tsx`: rotas lazy `/ajuda` e `/avisos` com migalhas dedicadas.
- `apps/web/src/ajuda-avisos/ajudaAvisos.test.tsx` e `e2e/ajuda-avisos.spec.ts`: cobertura Vitest (3 testes) e E2E Playwright + Axe em claro/escuro a `1280px`.

## Verificação
- `pnpm test:e2e`: 15 testes aprovados em 14,1s (sem rolagem horizontal e zero violações serious/critical no Axe claro e escuro).
- `pnpm qualidade`: saída `0` (`biome check .` em 539 arquivos, `typecheck`, `packages/shared` 28 testes, `apps/api` verde, `apps/web` 42 testes, `tools` 7 testes e `check:float`).
