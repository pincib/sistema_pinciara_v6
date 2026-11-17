# Etapa 1.3 — Matriz de permissões e guard

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 1.3"`

## O que foi feito
- Criada migração `0005_matriz_permissoes.ts` com tabela `public.matriz_permissoes` (`perfil`, `modulo`, `acao`, `permitido`, PK composta).
- Implementados `PermissoesRepository`, `PermissoesService` e `PermissoesGuard` global executando após `SessaoGuard` e `ModuloAtivoGuard`.
- Implementada regra de negação por padrão (sem linha na matriz = negado com 403 `SEM_PERMISSAO`) e hierarquia implícita (`gerenciar` ⊃ `escrever` ⊃ `ler`).
- Garantido que o perfil `gestor` sempre passa e não pode ter permissões alteradas ou removidas pela matriz, e que indicadores gerenciais (`indicador_financeiro`, `indicador_comercial`, `indicador_administrativo`) permanecem exclusivos do gestor tanto no guard quanto em `PUT /perfis/matriz`.
- Criado `PerfisController` (`GET /perfis/matriz`, `PUT /perfis/matriz` restrito ao gestor) e aplicado `@RestritoAGestor()` também em `UsuariosController`.
- Adicionados schemas Zod de matriz em `packages/shared/src/nucleo.schemas.ts`.

## Arquivos principais
- `apps/api/db/migrations/0005_matriz_permissoes.ts` e `apps/api/db/types.ts`
- `apps/api/src/nucleo/perfis/` (`permissoes.repository.ts`, `permissoes.service.ts`, `permissoes.guard.ts`, `perfis.controller.ts`)
- `apps/api/src/nucleo/modulos.registry.ts` — decorador `@RestritoAGestor()`
- `apps/api/src/nucleo/usuarios/usuarios.controller.ts`, `nucleo.module.ts`, `app.module.ts`
- `packages/shared/src/nucleo.schemas.ts`
- `apps/api/test/integracao/0005_matriz_permissoes.test.ts`

## Testes
- Unitários: 30 passando (`packages/shared`: 21, `apps/web`: 3, `tools/`: 6)
- Contrato de rotas: 2 passando
- Integração: 13 passando contra `pinciara_test` (`0001_base`: 6, `0002_modulos_ativos`: 1, `0003_usuarios`: 3, `0004_sessoes_auth`: 2, `0005_matriz_permissoes`: 1)
- Comandos rodados: `pnpm db:migrar`, `pnpm qualidade` → todos verdes

## Decisões tomadas nesta etapa
- Criado `@RestritoAGestor()` ortogonal a `@Permite()` para proteger rotas exclusivas de gestor (como `GET /usuarios` e `GET/PUT /perfis/matriz`) sem impedir o uso de `nucleo.L` para rotas de leitura compartilhadas em etapas futuras.

## Pendências e riscos
- A gravação de alteração da matriz na tabela `auditoria` será acoplada na etapa 1.4.

## Fora de escopo (não feito de propósito)
- Auditoria append-only com hash encadeado (etapa 1.4).
- Regra de ownership (`somente_proprio`) por entidade, implementada nos policies de cada módulo de negócio.
