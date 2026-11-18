# Etapa 8.2 — Agenda, Recorrência, ICS e Token do Feed

## Entrega Realizada
- Criada migração `apps/api/db/migrations/0043_agenda.ts` (`agenda_eventos`, `agenda_participantes`, `agenda_tokens` com `token_hash char(64)`) e atualizados os tipos em `apps/api/db/types.ts`.
- Adicionados schemas de eventos, recorrência (`semanal`, `mensal`, `a_cada_n_meses`), escopo (`so_esta`, `esta_e_seguintes`) e filtros de agenda em `packages/shared/src/produtividade.schemas.ts`.
- Implementados `agenda.ics.ts` (RFC 5545 estrito com `CRLF` e UTC), `AgendaRepository`, `AgendaService` e `AgendaController` em `apps/api/src/produtividade/agenda/`, registrados em `MANIFESTO_PRODUTIVIDADE` e `ProdutividadeModule`:
  - Atribuição a outro usuário exige permissão `produtividade.gerenciar` (`403` sem ela).
  - Filtro de visibilidade (`privado`, `publico`, `perfis`, `pessoas`) aplicado na leitura e no feed.
  - Edição e remoção respeitam dono/`gerenciar` e propagação `so_esta` vs `esta_e_seguintes`.
  - `POST /agenda/token/revogar` gera token aleatório exibido uma única vez, persiste apenas SHA-256 e invalida tokens antigos no endpoint público sem sessão `GET /agenda/feed/:token.ics`.
- Teste de integração TDD em `apps/api/test/integracao/0050_agenda_ics.test.ts`.

## Verificação
- `pnpm db:migrar` aplicou `0043_agenda`.
- `pnpm qualidade` passou integralmente com saída `0`: `packages/shared` (28), `apps/api` (74 em 60 arquivos), `apps/web` (3), `tools` (7) e `check-no-float`.
