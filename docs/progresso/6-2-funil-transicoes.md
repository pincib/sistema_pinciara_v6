# Etapa 6.2 — Funil com matriz de transições

## Resumo
Implementada a matriz pura de transições do funil (`apps/api/src/comercial/funil.ts`) e os endpoints de transição (`POST /leads/:id/etapa`, `POST /leads/:id/perder`, `POST /leads/:id/reativar`), com histórico imutável append-only em `lead_historico_etapas` (`0033_lead_historico_etapas`), bloqueio contra salto inválido (`novo -> ganho`), exigência de motivo + detalhe ≥ 3 em perda, retorno `ganho <-> negociacao`, reativação restrita a `novo | contato | visita` e ajuste de pool do Vitest da API (`forks`, `isolate: false`) eliminando instabilidade nativa no Windows.

## Entregas principais
- **Migração `0033_lead_historico_etapas` (`apps/api/db/migrations/0033_lead_historico_etapas.ts`):** tabela append-only validando existência de lead em `BEFORE INSERT` (sem cascata em `TRUNCATE`) e bloqueando `UPDATE`/`DELETE`/`TRUNCATE` via triggers.
- **Domínio e API:** `apps/api/src/comercial/funil.ts`, `AlterarEtapaLeadSchema`/`PerderLeadSchema`/`ReativarLeadSchema` em `@pinciara/shared`, métodos no `LeadsService`/`Repository`/`Controller` e histórico incluído na ficha `GET /leads/:id`.
- **Infra de testes (`apps/api/vitest.config.ts`):** `pool: "forks"` com `isolate: false` e `maxWorkers: 1`.

## Verificação
- `pnpm db:migrar`: `0033_lead_historico_etapas` aplicada.
- `pnpm qualidade`: Biome, TypeScript, 97 testes (`funil-leads.test.ts`, `0038_funil_leads.test.ts` e toda a suíte) e `check-no-float` aprovados.
