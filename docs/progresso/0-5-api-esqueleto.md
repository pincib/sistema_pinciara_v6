# Etapa 0.5 — API NestJS: esqueleto, erros, validação e handler da Vercel

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 0.5"`

## O que foi feito
- Configurado NestJS 12 em `apps/api` com prefixo global `/api/v1` e `x-powered-by` desabilitado.
- Criado endpoint público `GET /api/v1/health` retornando `{ ok: true }` sem campo de versão (`HealthController`).
- Criado `CorrelacaoMiddleware` gerando/propagando `X-Correlation-Id`, aplicando cabeçalhos básicos de segurança (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`) e registrando log JSON estruturado ao final da requisição.
- Criado `FiltroExcecoesGlobal` traduzindo `DominioErro`, erros de trigger PostgreSQL (`SQLSTATE P0001`), `HttpException` e erros genéricos em `{ erro: { codigo, mensagem, campos?, correlacao } }`, sem expor stack trace, SQL ou nomes de tabela.
- Criado `ZodValidationPipe` usando Zod 4 em `packages/shared` e `apps/api` retornando 400 com `erro.campos`.
- Criados `apps/api/src/main.ts` (execução local) e `apps/api/api/index.ts` (handler serverless em cache para a Vercel).

## Arquivos principais
- `apps/api/src/app.factory.ts`, `apps/api/src/app.module.ts`, `apps/api/src/main.ts`, `apps/api/src/index.ts`
- `apps/api/api/index.ts` — entrypoint serverless Vercel
- `apps/api/src/health/health.controller.ts` — rota `/api/v1/health`
- `apps/api/src/shared-kernel/correlacao.middleware.ts`, `logger.ts`, `filtro-excecoes.ts`, `zod-validacao.pipe.ts`
- `apps/api/test/unit/esqueleto.test.ts` — testes supertest cobrindo health, handler Vercel, DominioErro, erro 500 mascarado, Zod e injeção de dependência
- `biome.json` — habilitado `unsafeParameterDecoratorsEnabled` para decoradores de parâmetro do NestJS

## Testes
- Unitários: 27 passando (21 em `packages/shared`, 2 em `apps/api`, 4 em `tools/`)
- Integração: N/A
- Comandos rodados: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm check:float` → todos verdes

## Decisões tomadas nesta etapa
- Configurado `unplugin-swc` + `@swc/core` em `apps/api/vitest.config.ts` para emitir metadados de injeção de dependência (`design:paramtypes`) nos testes com Vitest.
- Habilitados `esbuild` e `@swc/core` em `pnpm-workspace.yaml` (`allowBuilds`).
- Instalado `zod` em `packages/shared` e `apps/api` para compartilhamento de schemas nas próximas etapas.

## Pendências e riscos
- Em deploy na Vercel, validar na etapa 0.9/12.1 se o empacotador `@vercel/node` compila `emitDecoratorMetadata` ou se devemos compilar `apps/api` via `tsc` antes (mitigável com build explícito em `vercel.json`).

## Fora de escopo (não feito de propósito)
- Banco de dados/Kysely na API (etapa 0.6), autenticação e sessão (etapas 1.1–1.2), `ModuleRegistry` (etapa 0.7).
