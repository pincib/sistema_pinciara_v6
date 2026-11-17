# Etapa 0.9 — Pipeline de qualidade e configuração de deploy (sem publicar)

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 0.9"`

## O que foi feito
- Criado script raiz `qualidade` (`pnpm lint && pnpm typecheck && pnpm test && pnpm check:float`) em `package.json`.
- Configurado `vercel.json` na raiz com:
  - build estático do `apps/web` (`outputDirectory: "apps/web/dist"`);
  - rewrites separando `/api/(.*)` (enviado para `/api/index`) e fallback de SPA para `/index.html`;
  - cron diário (`/api/v1/jobs/executar-diario`, agenda `0 6 * * *`);
  - cabeçalhos de segurança (`Content-Security-Policy` sem `unsafe-inline` nem `unsafe-eval`, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`).
- Criado `api/index.ts` na raiz reexportando o entrypoint serverless `apps/api/api/index.ts`.
- Criado workflow de CI `.github/workflows/qualidade.yml` subindo serviço `postgres:16-alpine`, preparando `pinciara_dev` e `pinciara_test`, aplicando migrações e executando `pnpm qualidade` + build do frontend.
- Adicionada suíte `tools/config-deploy.test.ts` validando `vercel.json` e `.github/workflows/qualidade.yml`.

## Arquivos principais
- `package.json` — script raiz `qualidade`
- `vercel.json` — configuração de build, rewrites, cron diário e headers CSP
- `api/index.ts` — entrypoint serverless raiz apontando para `apps/api/api/index.ts`
- `.github/workflows/qualidade.yml` — pipeline CI com PostgreSQL 16
- `tools/config-deploy.test.ts` — validação automatizada de configuração de deploy e CI
- `apps/api/tsconfig.json` — inclui `../../api` no typecheck

## Testes
- Unitários + Contrato + Integração: 41 passando (`packages/shared`: 21, `apps/api`: 11, `apps/web`: 3, `tools/`: 6)
- Build web: `pnpm --filter @pinciara/web build` → verde
- Comandos rodados: `pnpm qualidade` → todos verdes (`lint`, `typecheck`, `test`, `check:float`)

## Decisões tomadas nesta etapa
- Configurado um cron diário consolidado (`/api/v1/jobs/executar-diario`) em `vercel.json` para compatibilidade inicial com plano gratuito da Vercel (`P5`), mantendo as rotas individuais `/api/v1/jobs/*` previstas em `01` §11.16.
- `style-src 'self'` mantido estrito na CSP; caso bibliotecas de gráficos/editor na fase 10 emitam estilos inline inevitáveis, reavaliar mantendo sempre `script-src 'self'` sem `unsafe-inline` ou `unsafe-eval`.

## Pendências e riscos
- Publicação real na Vercel e Supabase fica para a fase 12 (`P6`, `P16`); nada foi publicado nesta etapa.

## Fora de escopo (não feito de propósito)
- Criação de repositório remoto ou publicação na Vercel/Supabase (fase 12).
- Implementação das rotas `/api/v1/jobs/*` (fases seguintes).
