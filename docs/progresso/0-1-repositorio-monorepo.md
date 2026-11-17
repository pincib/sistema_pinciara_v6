# Etapa 0.1 — Repositório e monorepo

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 0.1"`

## O que foi feito
- Repositório Git inicializado com `.gitignore` bloqueando `.env`, `.env.*` (mantendo `!.env.example`), `node_modules/`, `dist/`, `.vercel/` e `var/`.
- Workspace pnpm configurado em `pnpm-workspace.yaml` para `apps/api`, `apps/web` e `packages/shared`.
- Configuração base TypeScript estrita (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) em `tsconfig.base.json`.
- Lint e formatação com Biome (`biome.json`) e `.editorconfig`.
- Esqueletos dos pacotes `@pinciara/shared`, `@pinciara/api` e `@pinciara/web`, e scripts raiz `lint`, `format`, `typecheck` e `test`.
- Registro inicial de pendências e contradições em `docs/pendencias.md`.

## Arquivos principais
- `.gitignore` — ignora segredos, artefatos de build e dados locais
- `.editorconfig` — padroniza UTF-8, LF e indentação com 2 espaços
- `pnpm-workspace.yaml` — define workspaces `apps/*` e `packages/*`
- `package.json` — scripts raiz (`lint`, `format`, `typecheck`, `test`) e dependências de desenvolvimento (`typescript`, `@biomejs/biome`)
- `tsconfig.base.json` — opções estritas compartilhadas de TypeScript
- `biome.json` — regras de lint (`preset: recommended`, `noExplicitAny: error`) e formatação
- `apps/api/`, `apps/web/`, `packages/shared/` — pacotes iniciais do monorepo
- `docs/pendencias.md` — lista inicial de pendências (`P1`–`P19`) e contradições (`C1`–`C9`)

## Testes
- Unitários: N/A (pacotes vazios nesta etapa)
- Integração: N/A
- Comandos rodados:
  - `pnpm install` → verde (sem erro)
  - `pnpm lint` → verde (13 arquivos checados, 0 avisos)
  - `pnpm typecheck` → verde (`@pinciara/shared`, `@pinciara/api`, `@pinciara/web`)
  - `pnpm test` → verde (sem falhas)
  - `git check-ignore` → `.env`, `.env.local`, `node_modules`, `dist`, `.vercel`, `var/` ignorados; `.env.example` permitido

## Decisões tomadas nesta etapa
- Indentação padronizada em 2 espaços no `biome.json` para alinhar com `.editorconfig` (`02` 0.1).
- `noExplicitAny: error` habilitado no Biome conforme `04_prompt_orquestrador.md` §6.
- Registradas em `docs/pendencias.md` as pendências e contradições entre `01`, `02`, `03` e `04` antes de iniciar o código de negócio.

## Pendências e riscos
- `P1`–`P19` e `C1`–`C9` registrados em `docs/pendencias.md`; nenhum bloqueia a fase 0.

## Fora de escopo (não feito de propósito)
- Instalação de NestJS, React, Vite, Kysely ou Vitest (etapas 0.2, 0.5, 0.6 e 0.8).
- Docker Compose e `.env.example` (etapa 0.4).
