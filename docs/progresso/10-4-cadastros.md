# Etapa 10.4 — Cadastros na tela

**Data:** 2026-11-19  
**Estado:** Concluída (`pnpm qualidade` e `pnpm test:e2e` verdes)

## Objetivo
Implementar todas as telas do módulo de Cadastros em desktop `>= 1280px`: listagem e KPIs de imóveis, ficha hub do imóvel respeitando módulos desligados, formulário longo com índice e cadastro inline de proprietário (100% cota), pessoas (6 papéis e avaliações), edifícios, pendentes, exportações (CSV/XLSX/PDF) e importação CSV em etapas.

## Arquivos alterados e criados
- `apps/web/src/design/tokens.css`, `apps/web/src/shell/shell.css` e `apps/web/src/nucleo/nucleo.css`: adicionado `--nav-on-active` (`#001233`) garantindo contraste AA (10,9:1) no item ativo do menu superior nos dois temas e padronização de variáveis suaves para `--surface-2` e `--overlay`.
- `apps/web/src/cadastros/cadastrosApi.ts`: cliente tipado para imóveis, proprietários, histórico de código, placas, módulos relacionados, pessoas, papéis, avaliações, edifícios, pendentes, importação em etapas e download seguro de exportações; conversão inteira de percentual para pontos-base sem float.
- `apps/web/src/cadastros/ImoveisListPage.tsx`, `ImovelFormPage.tsx` e `ImovelFichaPage.tsx`: listagem com KPIs, filtros, lote e exportações; ficha hub com 10 abas exibindo `FaixaDesligado` para módulos desativados; formulário com índice fixo e criação inline de proprietário com validação 100%.
- `apps/web/src/cadastros/PessoasListPage.tsx` e `PessoaFichaPage.tsx`: listagem por papel/tipo/pendente, gestão dos 6 papéis, avaliação de prestador e conclusão de cadastro pendente.
- `apps/web/src/cadastros/EdificiosPage.tsx`, `PendentesPage.tsx` e `ImportacaoPage.tsx`: CRUD de edifícios, fila de pendentes e importação CSV guiada (carregar -> mapear -> dry-run -> gravar/desfazer).
- `apps/web/src/app/App.tsx`: `React.lazy` + `GuardaRota` por módulo e permissão em `/cadastros/*`.
- `apps/web/src/cadastros/cadastros.test.tsx` e `e2e/cadastros.spec.ts`: testes Vitest e E2E Playwright + Axe claro/escuro em `1280px`.

## Verificação
- `pnpm --filter @pinciara/web build`: concluído em 771ms com code-splitting lazy (`index` 442.17 kB).
- `pnpm test:e2e`: 5 testes aprovados em 5,7s (zero violações serious/critical no Axe claro e escuro).
- `pnpm qualidade`: saída `0` (`biome check .` em 470 arquivos, `typecheck`, `packages/shared` 28 testes, `apps/api` 83 testes, `apps/web` 13 testes, `tools` 7 testes e `check:float`).
