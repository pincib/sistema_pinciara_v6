# Etapa 10.3 — Núcleo na tela

**Data:** 2026-11-19  
**Estado:** Concluída (`pnpm qualidade` e `pnpm test:e2e` verdes)

## Objetivo
Implementar as telas e o fluxo de autenticação real do módulo Núcleo: login com mensagem de erro genérica, troca obrigatória de senha temporária e área administrativa (`/admin`) restrita a gestores com 7 abas completas.

## Arquivos alterados e criados
- `apps/web/src/design/formatadores.ts`: utilitários reutilizáveis `formatarDataPtBr` e `formatarDataHoraPtBr` no fuso `America/Sao_Paulo`.
- `apps/web/src/nucleo/nucleoApi.ts`: cliente tipado dos endpoints de autenticação, usuários, matriz de permissões, módulos ativos, auditoria, campos personalizados, listas do sistema, configuração de campos de cadastros e lixeira.
- `apps/web/src/nucleo/LoginPage.tsx`: login com autocomplete e erro genérico `"E-mail ou senha inválidos."` sem vazamento de status de usuário.
- `apps/web/src/nucleo/TrocarSenhaPage.tsx`: validação com `TrocarSenhaSchema` e desbloqueio do sistema após atualização da senha.
- `apps/web/src/nucleo/AdminPage.tsx` e `apps/web/src/nucleo/admin/`: guarda de perfil gestor + abas `Usuários` (com exibição única da senha temporária gerada), `Permissões` (matriz por perfil/módulo/ação), `Módulos` (toggle com confirmação), `Auditoria` (filtros + paginação + inspeção de hashes e payload), `Campos personalizados`, `Listas e Cadastros` (respeitando `travado_prd`) e `Lixeira` (restaurar, excluir definitivo e esvaziar com confirmação numérica).
- `apps/web/src/nucleo/nucleo.css`, `apps/web/src/main.tsx` e `apps/web/src/app/App.tsx`: roteamento autenticado com redirecionamento forçado para `/trocar-senha`, preservação de `/design` e `/design/shell`.
- `apps/web/src/nucleo/nucleo.test.tsx` e `e2e/nucleo.spec.ts`: testes automatizados Vitest e Playwright E2E com Axe nos modos claro e escuro em `1280px`.

## Verificação
- `pnpm --filter @pinciara/web test`: 5 arquivos, 11 testes aprovados.
- `pnpm test:e2e`: 4 testes E2E aprovados (login, troca obrigatória, menu overflow "Mais" até `/admin`, zero rolagem horizontal e zero violações serious/critical no Axe claro e escuro).
- `pnpm qualidade`: saída `0` (`biome check .` em 459 arquivos, `typecheck`, `packages/shared` 28 testes, `apps/api` 83 testes, `apps/web` 11 testes, `tools` 7 testes e `check:float`).
