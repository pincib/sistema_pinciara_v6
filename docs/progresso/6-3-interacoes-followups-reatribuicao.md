# Etapa 6.3 — Interações, follow-ups e reatribuição

## Resumo
Implementadas interações append-only (`lead_interacoes`), follow-ups idempotentes por `(lead_id, data_agendada, tipo)` (`lead_followups`) com conclusão/cancelamento, e reatribuição manual auditada (`lead_reatribuicoes`, restrita a `comercial.gerenciar` e motivo ≥ 3 caracteres). O primeiro registro de interação atualiza `data_primeiro_contato` e marca `status_sla = 'cumprido'` mantendo imutabilidade nas demais interações.

## Entregas principais
- **Migração `0034_lead_interacoes_followups_reatribuicoes` (`apps/api/db/migrations/0034_lead_interacoes_followups_reatribuicoes.ts`):**
  - `lead_interacoes` e `lead_reatribuicoes` append-only (`BEFORE INSERT` valida lead + `BEFORE UPDATE/DELETE/TRUNCATE` bloqueados).
  - `lead_followups` com `UNIQUE (lead_id, data_agendada, tipo)`.
- **API (`LeadsController`, `FollowUpsController`, `LeadsService`, `LeadsRepository`, `MANIFESTO_COMERCIAL`):**
  - `POST /api/v1/leads/:id/interacoes` (`comercial.escrever`).
  - `POST /api/v1/leads/:id/follow-ups` (`comercial.escrever`, HTTP `201` ou `200` quando repetido).
  - `POST /api/v1/follow-ups/:id/concluir` e `/cancelar` (`comercial.escrever`).
  - `POST /api/v1/leads/:id/reatribuir` (`comercial.gerenciar`, motivo ≥ 3).

## Verificação
- `pnpm db:migrar`: `0034_lead_interacoes_followups_reatribuicoes` aplicada.
- `pnpm qualidade`: Biome, TypeScript, 98 testes (`test/integracao/0039_interacoes_followups_reatribuicao.test.ts` e toda a suíte) e `check-no-float` aprovados.
