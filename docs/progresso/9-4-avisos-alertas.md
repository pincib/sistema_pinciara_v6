# Etapa 9.4 — Avisos (Sino) e Alertas

## Entrega Realizada
- Criada migração `apps/api/db/migrations/0047_avisos.ts` e atualizados `apps/api/db/types.ts`:
  - `avisos` com `UNIQUE (usuario_id, origem_chave)` garantindo idempotência de alertas e índice por `(usuario_id, lido_em, criado_em DESC)`.
  - `preferencias_avisos` com flag exclusiva `sino` (sem canal de e-mail nesta versão).
- Adicionados `TIPOS_AVISO`, `FiltroAvisosSchema` e `AtualizarPreferenciasAvisosSchema` em `packages/shared/src/avisos.schemas.ts`.
- Criado `AvisosModule` (`MANIFESTO_AVISOS`, `AvisosController`, `AvisosService`) e rota cron `POST /jobs/alertas-vencimento` (`MANIFESTO_JOBS`, `JobsController`), registrados em `AppModule`:
  - `GET /avisos`, `GET /avisos/contador`, `POST /avisos/:id/lido`, `POST /avisos/lidos`, `GET/PUT /avisos/preferencias` protegidos por `@SomenteSessao()` e filtrados estritamente pelo `usuario_id` autenticado (bloqueando acesso cruzado entre usuários).
  - Job `POST /jobs/alertas-vencimento` gera alertas de vencimentos (cobranças, contratos, seguros, tributos, garantias), ciclo bimestral, atribuições/follow-ups e pendências respeitando `preferencias_avisos.sino`, usando `ON CONFLICT DO NOTHING` em `(usuario_id, origem_chave)` e gravando execução em `jobs_execucoes`.
- Teste TDD em `apps/api/test/integracao/0058_avisos_alertas.test.ts`.

## Verificação
- `pnpm db:migrar` aplicou `0047_avisos`.
- `pnpm qualidade` aprovado com código `0`: `biome check .` (`414` arquivos), `typecheck`, `120` testes passando (`packages/shared` `28`, `apps/api` `82` em `68` arquivos, `apps/web` `3`, `tools` `7`) e `check-no-float` sem violações.
