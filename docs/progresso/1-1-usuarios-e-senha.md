# Etapa 1.1 — Usuários e senha

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 1.1"`

## O que foi feito
- Criada migração `0003_usuarios.ts` com tabela `public.usuarios`, índice único case-insensitive `uq_usuarios_email_lower` em `lower(email)` e índice parcial `idx_usuarios_perfil_ativo`.
- Implementado hashing com **argon2id** (`argon2@0.45.2`) e parâmetros fixos OWASP (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`), além de verificação com hash falso para tempo constante e geração criptográfica de senha temporária em `apps/api/src/shared-kernel/senha.ts`.
- Criados schemas Zod compartilhados (`CriarUsuarioSchema`, `AtualizarUsuarioSchema`, `LoginSchema`, `TrocarSenhaSchema`) em `packages/shared/src/nucleo.schemas.ts`.
- Criado módulo `NucleoModule` com `UsuariosRepository`, `UsuariosService` e `UsuariosController` (`GET /usuarios`, `POST /usuarios`, `PATCH /usuarios/:id`, `POST /usuarios/:id/ativar`, `POST /usuarios/:id/desativar`, `POST /usuarios/:id/senha-temporaria`), bloqueando desativação ou rebaixamento do último gestor ativo e protegendo `senha_hash`.
- Criado `tools/create-admin.ts` + `apps/api/src/nucleo/usuarios/criar-gestor.ts` (`pnpm create-admin`), exigindo entrada interativa sem senha padrão, recusando segunda execução sem `--forcar` e registrando log quando forçado.

## Arquivos principais
- `apps/api/db/migrations/0003_usuarios.ts` e `apps/api/db/types.ts`
- `apps/api/src/shared-kernel/senha.ts`
- `apps/api/src/nucleo/usuarios/` (`usuarios.repository.ts`, `usuarios.service.ts`, `usuarios.controller.ts`, `criar-gestor.ts`)
- `apps/api/src/nucleo/nucleo.module.ts` e `apps/api/src/app.module.ts`
- `packages/shared/src/nucleo.schemas.ts` e `packages/shared/src/index.ts`
- `tools/create-admin.ts` e `package.json`
- `apps/api/test/integracao/0003_usuarios.test.ts`

## Testes
- Unitários: 30 passando (`packages/shared`: 21, `apps/web`: 3, `tools/`: 6)
- Contrato de rotas: 2 passando
- Integração: 10 passando contra `pinciara_test` (`0001_base`: 6, `0002_modulos_ativos`: 1, `0003_usuarios`: 3)
- Comandos rodados: `pnpm qualidade`, `pnpm db:migrar` → todos verdes

## Decisões tomadas nesta etapa
- Adotado `@Inject(...)` explícito nos construtores NestJS para imunidade à otimização `useImportType` do Biome e compatibilidade com empacotadores serverless sem `emitDecoratorMetadata`.
- Lógica de `create-admin` concentrada em `apps/api/src/nucleo/usuarios/criar-gestor.ts` e invocada pelo wrapper CLI `tools/create-admin.ts` via `tsx`, garantindo resolução de dependências (`argon2`, `kysely`) e checagem de tipos estrita.
- Utilizado pacote `argon2` (`argon2id`) em vez de `crypto.argon2` nativo do Node 24 para garantir compatibilidade com Vercel Node 22 LTS.

## Pendências e riscos
- A gravação de `create-admin --forcar` na tabela `auditoria` será acoplada na etapa 1.4, quando a tabela `auditoria` for criada (atualmente grava em log estruturado).
- A proteção por sessão/CSRF e pela matriz de permissões nas rotas `/usuarios` será ativada nas etapas 1.2 e 1.3.

## Fora de escopo (não feito de propósito)
- Sessões, login, logout e CSRF (etapa 1.2).
- Matriz de permissões e guard de perfis (etapa 1.3).
