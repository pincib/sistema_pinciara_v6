# Etapa 1.2 — Sessão no banco: login, logout, sessão e CSRF

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 1.2"`

## O que foi feito
- Criada migração `0004_sessoes.ts` com tabela `public.sessoes` (`id bytea`, `usuario_id`, `csrf`, `expira_em`, `ultimo_uso_em`, `ip`, `user_agent`, `revogada_em`) e índice parcial para sessões ativas.
- Adicionado `RelogioModule` (`RELOGIO_TOKEN`) em `apps/api/src/shared-kernel/relogio.ts` para injeção determinística de tempo em expiração de sessão e fluxos temporais.
- Implementados `SessoesRepository`, `AuthService`, `AuthController` (`POST /auth/login`, `POST /auth/logout`, `GET /auth/sessao`, `POST /auth/trocar-senha`) e `SessaoGuard` global.
- Cookie `pinciara_sid` configurado com `HttpOnly`, `SameSite=Lax`, `Path=/` e `Secure` em produção/Vercel; token guardado exclusivamente como hash SHA-256 em `sessoes.id`; expiração absoluta de 12 horas e atualização de `ultimo_uso_em` limitada a intervalos de 5 minutos.
- Proteção CSRF por sessão via cabeçalho `X-CSRF-Token` comparada com `timingSafeEqual` em todas as mutações autenticadas (isento em login público e rotas de cron protegidas por `CRON_SECRET`).
- Bloqueio de rotas normais enquanto `trocar_senha = true` (permitindo apenas `/auth/sessao`, `/auth/logout` e `/auth/trocar-senha`), e revogação automática de todas as sessões ao desativar usuário e das outras sessões ao trocar a senha.

## Arquivos principais
- `apps/api/db/migrations/0004_sessoes.ts` e `apps/api/db/types.ts`
- `apps/api/src/shared-kernel/relogio.ts`
- `apps/api/src/nucleo/auth/` (`sessoes.repository.ts`, `auth.service.ts`, `auth.controller.ts`, `sessao.guard.ts`)
- `apps/api/src/nucleo/modulos.registry.ts`, `nucleo.module.ts`, `app.module.ts`
- `apps/api/src/nucleo/usuarios/usuarios.service.ts` — revogação de sessões ao desativar
- `apps/api/test/integracao/0004_sessoes_auth.test.ts` e atualização de autenticação em `0003_usuarios.test.ts`

## Testes
- Unitários: 30 passando (`packages/shared`: 21, `apps/web`: 3, `tools/`: 6)
- Contrato de rotas: 2 passando
- Integração: 12 passando contra `pinciara_test` (`0001_base`: 6, `0002_modulos_ativos`: 1, `0003_usuarios`: 3, `0004_sessoes_auth`: 2)
- Comandos rodados: `pnpm db:migrar`, `pnpm qualidade` → todos verdes

## Decisões tomadas nesta etapa
- Hash da sessão armazenado com SHA-256 direto do token opaco de 32 bytes conforme `01` §6.2.
- `0003_usuarios.test.ts` atualizado para autenticar como gestor e enviar `X-CSRF-Token`, mantendo todas as asserções originais após ativação do `SessaoGuard` global.

## Pendências e riscos
- Sem limite de tentativas de login nesta versão (`P9`, registrado em `docs/pendencias.md`), com `falha_login` emitida no log estruturado e pronta para gravação na tabela `auditoria` na etapa 1.4.

## Fora de escopo (não feito de propósito)
- Verificação da matriz de permissões por perfil × módulo × ação (etapa 1.3).
- Gravação na tabela `auditoria` (etapa 1.4).
