# Etapa 1.4 — Auditoria com hash e mascaramento

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 1.4"`

## O que foi feito
- Criada migração `0006_auditoria.ts` com tabela `public.auditoria` append-only protegida pelas triggers `trg_auditoria_nao_muda_row` (`UPDATE`/`DELETE`) e `trg_auditoria_nao_muda_truncate` (`TRUNCATE`), com hash encadeado (`hash_anterior`, `hash` SHA-256).
- Implementados `auditoria.hash.ts` (`registrarEventoAuditoria` com `pg_advisory_xact_lock(hashtext('public.auditoria'))`, serialização JSON determinística e `verificarCadeiaAuditoria`), `AuditoriaService` e `AuditoriaController` (`GET /api/v1/auditoria` restrito ao gestor com filtros por entidade, entidadeId, usuário, ação e intervalo de datas).
- Aplicado mascaramento e sanitização de campos sensíveis (`sanitizarParaAuditoria`) antes da gravação e omitidas explicitamente senhas e tokens em `UsuariosService`, `AuthService`, `PermissoesService` e `criarPrimeiroGestor`.
- Criado comando `pnpm verificar:auditoria` (`tools/verificar-auditoria.ts`) para auditoria de integridade da cadeia SHA-256 no banco.

## Arquivos principais
- `apps/api/db/migrations/0006_auditoria.ts` e `apps/api/db/types.ts`
- `apps/api/src/nucleo/auditoria/` (`auditoria.hash.ts`, `auditoria.service.ts`, `auditoria.controller.ts`)
- `apps/api/src/nucleo/nucleo.module.ts` e `apps/api/src/app.module.ts`
- `apps/api/src/nucleo/usuarios/` (`usuarios.service.ts`, `usuarios.controller.ts`, `criar-gestor.ts`)
- `apps/api/src/nucleo/auth/` (`auth.service.ts`, `auth.controller.ts`)
- `apps/api/src/nucleo/perfis/` (`permissoes.service.ts`, `perfis.controller.ts`)
- `packages/shared/src/nucleo.schemas.ts`
- `tools/verificar-auditoria.ts` e `package.json`
- `apps/api/test/integracao/0006_auditoria.test.ts`

## Testes
- Unitários: 32 passando (`packages/shared`: 21, `apps/web`: 3, `apps/api/test/unit`: 2, `tools/`: 6)
- Contrato de rotas: 2 passando
- Integração: 14 passando contra `pinciara_test` (`0001_base`: 6, `0002_modulos_ativos`: 1, `0003_usuarios`: 3, `0004_sessoes_auth`: 2, `0005_matriz_permissoes`: 1, `0006_auditoria`: 1)
- Comandos rodados: `pnpm db:migrar`, `pnpm qualidade`, `pnpm verificar:auditoria` → todos verdes

## Decisões tomadas nesta etapa
- Omitida FK rígida de `auditoria.usuario_id` para `usuarios(id)` para preservar a trilha histórica imutável mesmo após expurgo futuro de usuários inativos (> 90 dias na lixeira) e evitar conflito em `TRUNCATE usuarios` nos testes de integração.
- Usado `pg_advisory_xact_lock(hashtext('public.auditoria'))` dentro da transação de escrita para serializar o cálculo de `hash_anterior -> hash` sem perda de consistência em gravações concorrentes.

## Pendências e riscos
- Nenhuma pendência bloqueante; próximas etapas da Fase 1 e fases de negócio devem sempre chamar `auditoria.registrar(tx, ...)` dentro da transação de cada escrita.

## Fora de escopo (não feito de propósito)
- Verificação da cadeia de `razao` financeiro (etapa 4.6).
- Campos personalizados (etapa 1.5), listas do sistema (etapa 1.6), lixeira/busca (etapa 1.7) e backup local (etapa 1.8).
