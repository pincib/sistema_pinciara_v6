# Etapa 0.6 — Banco: migrações e base de SQL

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 0.6"`

## O que foi feito
- Configurado `Kysely` sobre `pg` em `apps/api/src/shared-kernel/banco.ts`, com parsers globais do `pg` convertendo `int8` (OID 20) em `bigint` nativo (nunca `number`) e `date` (OID 1082) em string ISO `YYYY-MM-DD`, além de `search_path=public`.
- Implementado `Migrator` em `apps/api/db/migrador.ts` com provedor compatível com URLs `file://` no Windows/Linux, e CLI `apps/api/db/cli.ts` com comandos raiz `pnpm db:migrar` e `pnpm db:desfazer-ultima` (bloqueado se `NODE_ENV=production`).
- Criada migração `0001_base.ts` (imutável após publicada):
  - extensões `pgcrypto` e `pg_trgm`;
  - tabela `public.sequencias`;
  - função/trigger reutilizável `public.fn_bloquear_mutacao_append_only()` (bloqueia `UPDATE`, `DELETE` e `TRUNCATE` com `SQLSTATE P0001`, código `REGRA_NEGOCIO: REGISTRO_IMUTAVEL_APPEND_ONLY`);
  - função `public.fn_atualiza_versao()` incrementando `versao`;
  - revogação de privilégios de `PUBLIC`, `anon` e `authenticated` no schema `public`, tabelas, sequências e funções (incluindo `ALTER DEFAULT PRIVILEGES`), sem uso de RLS nem Auth/Storage do Supabase.
- Criada suíte de integração contra PostgreSQL 16 real em `apps/api/test/integracao/0001_base.test.ts`.

## Arquivos principais
- `apps/api/db/migrations/0001_base.ts` — migração base do schema `public`
- `apps/api/db/types.ts` — tipagem Kysely inicial (`sequencias`)
- `apps/api/db/migrador.ts`, `apps/api/db/cli.ts` — executor e CLI de migrações
- `apps/api/src/shared-kernel/banco.ts` — pool `pg`, parser `int8`/`date` e instância Kysely
- `apps/api/test/integracao/0001_base.test.ts` — testes de integração em `pinciara_test`
- `apps/api/vitest.config.ts` — `fileParallelism: false` para suítes de integração no banco de teste
- `package.json`, `apps/api/package.json`, `apps/api/tsconfig.json`, `pnpm-lock.yaml`

## Testes
- Unitários: 27 passando (21 `packages/shared`, 2 `apps/api` unit, 4 `tools/`)
- Integração: 6 passando em `apps/api/test/integracao/0001_base.test.ts` contra `pinciara_test` real (int8 como bigint, extensões/sequencias, bloqueio append-only em UPDATE/DELETE/TRUNCATE, trigger de versão, `anon`/`authenticated` sem privilégio, `down`/`up`)
- Comandos rodados: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm check:float`, `pnpm db:migrar`, `pnpm db:desfazer-ultima`, `pnpm db:migrar` → todos verdes

## Decisões tomadas nesta etapa
- Implementado `ProvedorMigracoesArquivo` usando `pathToFileURL` no lugar de `FileMigrationProvider` padrão do Kysely por incompatibilidade de caminhos Windows `C:\` no loader ESM do Node 24.
- Adicionado parser de `date` (OID 1082) para string ISO em `banco.ts` para evitar deslocamentos de fuso horário em datas de calendário.
- Configurado `fileParallelism: false` no Vitest da API para execução determinística de testes contra o mesmo banco `pinciara_test`.

## Pendências e riscos
- Em produção (etapa 12.1), garantir criação e concessão mínima de privilégios ao usuário de aplicação não superusuário (`DATABASE_URL`), mantendo `anon` e `authenticated` sem acesso ao schema `public`.

## Fora de escopo (não feito de propósito)
- `ModuleRegistry` e tabela `modulos_ativos` (etapa 0.7).
- Tabelas de usuários e autenticação (fase 1).
