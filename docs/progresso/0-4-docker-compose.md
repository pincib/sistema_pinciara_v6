# Etapa 0.4 — Docker Compose de desenvolvimento

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 0.4"`

## O que foi feito
- Criado `docker-compose.yml` com serviço `postgres` (`postgres:16-alpine`), volume nomeado `pinciara_v6_pgdata`, porta configurável por `DEV_PORTA_DB` (padrão local `5436` para não colidir com a porta `5435` da v5) e healthcheck.
- Criado `.env.example` contendo todas as variáveis de `01` §14 e suporte ao banco de teste (`DATABASE_URL_TEST`) sem nenhum valor secreto preenchido.
- Criados os scripts `tools/db-env.ts`, `tools/db-criar-teste.ts` (`pnpm db:criar-teste`) e `tools/db-testar-conexao.ts` (`pnpm db:testar-conexao`) usando `pg` e carregamento nativo de `.env` do Node 24.
- Adicionado teste `tools/env-example.test.ts` garantindo que `.env.example` lista todas as variáveis obrigatórias com valores vazios.
- Criado `README.md` com instruções de ambiente local.

## Arquivos principais
- `docker-compose.yml` — banco PostgreSQL 16 local com volume persistente
- `.env.example` — modelo de variáveis de ambiente sem segredos
- `README.md` — guia de inicialização local
- `tools/db-env.ts`, `tools/db-criar-teste.ts`, `tools/db-testar-conexao.ts` — criação de `pinciara_test` e teste de conexão
- `tools/env-example.test.ts` — validação de `.env.example`
- `package.json`, `pnpm-lock.yaml`, `tsconfig.tools.json` — adição de `pg`, `@types/pg` e scripts de banco

## Testes
- Unitários: 25 passando (21 em `packages/shared` + 4 em `tools/`)
- Integração: `pnpm db:testar-conexao` conectando nos bancos reais `pinciara_dev` e `pinciara_test` no Docker
- Comandos rodados: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm check:float`, `pnpm db:testar-conexao` → todos verdes

## Decisões tomadas nesta etapa
- Porta padrão local `5436` para evitar conflito com `pinciara_v5_postgres` (`5435`) em execução na máquina.
- Nenhuma senha padrão versionada no `docker-compose.yml` (`POSTGRES_PASSWORD` exigida via `.env` local ignorado pelo Git).

## Pendências e riscos
- Nenhum bloqueio aberto.

## Fora de escopo (não feito de propósito)
- Serviços `api` e `web` no `docker-compose.yml` e migrações SQL (etapas 0.5, 0.6 e 0.8).
