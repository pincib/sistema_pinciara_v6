# Etapa 10.6 — Contratos e garantias na tela

**Data:** 2026-11-19  
**Estado:** Concluída (`pnpm qualidade` e `pnpm test:e2e` verdes)

## Objetivo
Implementar todas as telas do módulo de Contratos e Garantias em `/contratos`: listagem, formulário de contrato com cotas de inquilinos somando 100%, ficha do contrato com prontuário, aditivos e linha do tempo append-only, gestão de garantias (sinalizando pendência e aviso P11 na caução), projeção de reajustes em 60 dias e índices econômicos, aplicação de reajuste com carta PDF e emissão de contrato PDF em nova aba, editor versionado de modelos e simulação/efetivação de rescisão pela Lei 8.245/91.

## Arquivos alterados e criados
- `apps/web/src/contratos/contratosApi.ts`: cliente tipado para contratos, inquilinos, ativação, linha do tempo, aditivos, garantias, pendências, índices econômicos, projeção 60 dias, reajustes, simulação/rescisão e modelos de contrato.
- `apps/web/src/contratos/ContratosListPage.tsx`: abas `Contratos`, `Reajustes (60 dias)` (com cadastro de índices econômicos), `Pendências de garantia` e `Modelos de contrato` (edição e restauração para original).
- `apps/web/src/contratos/ContratoFormPage.tsx`: formulário com conversão segura via `converterReaisParaCentavos` e validação 100% de cotas de inquilinos antes do envio.
- `apps/web/src/contratos/ContratoFichaPage.tsx`: links PDF (`modelo.pdf` e `carta.pdf`) abrindo em nova aba (`target="_blank"`), aditivos, garantias, reajuste anual e simulação de rescisão com `ConfirmacaoDialog` antes de gravar.
- `apps/web/src/app/App.tsx`: rotas lazy `/contratos`, `/contratos/novo` e `/contratos/:id` com guarda de módulo e migalhas.
- `apps/web/src/contratos/contratos.test.tsx` e `e2e/contratos.spec.ts`: testes Vitest e E2E Playwright + Axe claro/escuro em `1280px`.

## Verificação
- `pnpm --filter @pinciara/web build`: chunks lazy gerados sem avisos.
- `pnpm test:e2e`: 7 testes aprovados em 6,6s (zero violações serious/critical no Axe claro e escuro).
- `pnpm qualidade`: saída `0` (`biome check .` em 481 arquivos, `typecheck`, `packages/shared` 28 testes, `apps/api` 83 testes, `apps/web` 16 testes, `tools` 7 testes e `check:float`).
