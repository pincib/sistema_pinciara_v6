# Etapa 0.7 — Registro de módulos (`ModuleRegistry`)

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 0.7"`

## O que foi feito
- Criada migração `0002_modulos_ativos.ts` com a tabela `public.modulos_ativos` (`nome`, `ativo`, `ativado_em`, `desativado_em`).
- Definido `ModuleManifest`, decoradores `@Modulo`, `@Permite`, `@RotaPublica`, `@SomenteSessao`, `@SomenteGestor`, `@SomenteCron` e o serviço `ModulosRegistryService` em `apps/api/src/nucleo/modulos.registry.ts`.
- Implementado `ModuloAtivoGuard` (`APP_GUARD` global) recusando rotas sem permissão declarada (`SEM_PERMISSAO`) e respondendo 404 (`NAO_ENCONTRADO`) quando o módulo está desligado.
- Implementado `verificarContratoRotasApp`, executado no bootstrap da API (`configurarAplicacaoNest`) e na suíte `apps/api/test/contratos-rotas/rotas-permissoes.test.ts`, falhando se qualquer rota HTTP não declarar permissão.
- Adicionado `BancoModule` (`@Global()`) gerenciando o pool Kysely no NestJS e atualizada a rota `/api/v1/health` com `@RotaPublica()`.

## Arquivos principais
- `apps/api/db/migrations/0002_modulos_ativos.ts` e `apps/api/db/types.ts`
- `apps/api/src/nucleo/modulos.registry.ts` — manifestos, decoradores, registry, guard e inspetor de contrato de rotas
- `apps/api/src/shared-kernel/banco.module.ts` — módulo global Kysely para injeção
- `apps/api/src/app.module.ts`, `apps/api/src/app.factory.ts`, `apps/api/src/health/health.controller.ts`
- `apps/api/test/integracao/0002_modulos_ativos.test.ts` — integração contra `pinciara_test`
- `apps/api/test/contratos-rotas/rotas-permissoes.test.ts` — teste automático de contrato de rotas
- `apps/api/vitest.config.ts` — `testTimeout` e `hookTimeout` ajustados para integração real em Docker

## Testes
- Unitários: 27 passando (`packages/shared`: 21, `apps/api` unit: 2, `tools/`: 4)
- Contrato de rotas: 2 passando (`AppModule` validado + teste negativo com rota sem permissão falhando)
- Integração: 7 passando contra `pinciara_test` (`0001_base`: 6, `0002_modulos_ativos`: 1)
- Comandos rodados: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm check:float`, `pnpm db:migrar` → todos verdes

## Decisões tomadas nesta etapa
- `BancoModule` retorna `null` quando `DATABASE_URL` está ausente para permitir testes unitários isolados de `AppModule` sem banco configurado, mantendo erro explícito caso um serviço de banco execute consultas sem `DATABASE_URL`.
- Verificação de contrato de rotas acoplada a `configurarAplicacaoNest(app)` para impedir subida da API com rota desprotegida.

## Pendências e riscos
- A verificação de perfil × matriz × dono na autorização em código será acoplada na fase 1 (etapa 1.3), complementando o `ModuloAtivoGuard`.

## Fora de escopo (não feito de propósito)
- Autenticação, sessão, tabela `matriz_permissoes` e rotas administrativas `/modulos` (fase 1).
