# Etapa 10.13 — Dashboards (Início, Financeiro, Comercial, Administrativo)

**Data:** 2026-11-19  
**Estado:** Concluída (`pnpm qualidade` e `pnpm test:e2e` verdes)

## Objetivo
Após aprovação da lista de gráficos (`P14`/`P15` em `docs/pendencias.md`), implementar os painéis `/` (`Início`, adaptado por perfil: gestor, financeiro, comercial, administrativo) e `/dashboards` (Financeiro, Comercial e Administrativo restritos ao perfil gestor) com Recharts (`vendor-recharts`), wrapper reutilizável `graficos/` contendo esqueleto de carregamento, tabela equivalente acessível, exportação CSV, seletor de período (incluindo personalizado e comparação com período anterior) e cores exclusivas dos tokens CSS (`--s1..--s5`, `--ok`, `--warn`, `--danger`), adaptando automaticamente ao alternar tema claro/escuro.

## Arquivos alterados e criados
- `docs/pendencias.md`: atualização de `P14` e `P15` para `Resolvida` com a lista confirmada.
- `apps/web/package.json`, `pnpm-lock.yaml` e `apps/web/vite.config.ts`: instalação de `recharts` (`3.11.0`) e chunk dedicado `vendor-recharts`.
- `apps/web/src/graficos/{GraficoCartao,GraficosCompartilhados,index}.tsx`: wrapper de gráficos com esqueleto, tabela equivalente (`TabelaDados`), exportação CSV (`;`) e gráficos usando exclusivamente tokens CSS.
- `apps/web/src/dashboards/{indicadoresApi,PeriodoSeletor,InicioPage,DashboardsPage}.tsx`: cliente tipado, seletor de período/comparação e painéis `/` + `/dashboards` (bloqueando não-gestor sem disparar consultas restritas).
- `apps/web/src/app/App.tsx`: substituição da página inicial provisória pela `InicioPage` lazy e adição da rota lazy `/dashboards` com migalha.
- `apps/web/src/dashboards/dashboards.test.tsx` e `e2e/dashboards.spec.ts`: cobertura Vitest (3 testes) e E2E Playwright + Axe em claro/escuro a `1280px` verificando alternância de cores dos tokens e ausência de rolagem horizontal.

## Verificação
- `pnpm test:e2e`: 14 testes aprovados em 21,4s (sem rolagem horizontal e zero violações serious/critical no Axe claro e escuro).
- `pnpm qualidade`: saída `0` (`biome check .` em 534 arquivos, `typecheck`, `packages/shared` 28 testes, `apps/api` verde, `apps/web` 39 testes, `tools` 7 testes e `check:float`).
