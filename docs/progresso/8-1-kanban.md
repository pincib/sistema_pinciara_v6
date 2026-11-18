# Etapa 8.1 — Kanban (Posição Fracionária Inteira e Regras de Coluna)

## Entrega Realizada
- Criada migração `apps/api/db/migrations/0042_kanban.ts` (`kanban_quadros`, `kanban_colunas`, `kanban_cards` com trigger de versão e FK `imovel_id ON DELETE SET NULL`, `kanban_checklist`, `kanban_rotulos`, `kanban_card_rotulos`) e atualizados os tipos em `apps/api/db/types.ts`.
- Adicionados schemas em `packages/shared/src/produtividade.schemas.ts` e exportados em `packages/shared/src/index.ts`.
- Criado `ProdutividadeModule` e `MANIFESTO_PRODUTIVIDADE`, registrados em `AppModule`, com `KanbanController`, `KanbanService` e `KanbanRepository`:
  - Posicionamento inteiro fracionário iniciando em passos de `1_000_000_000` (`(prev + next) / 2n`), alterando apenas 1 linha por movimento normal e renumerando automaticamente a coluna (excluindo o card movido antes de validar a versão) quando o intervalo esgota.
  - Validação otimista por `versao` (`409 CONFLITO_VERSAO`) e regra `motivo_obrigatorio` em coluna de perda (`422 REGRA_NEGOCIO`).
  - Rotas para quadros, colunas, cards, movimento e checklist.
- Teste de integração TDD em `apps/api/test/integracao/0049_kanban.test.ts` (inclui 40 divisões sucessivas no mesmo intervalo).

## Verificação
- `pnpm db:migrar` aplicou `0042_kanban`.
- `pnpm qualidade` passou integralmente com saída `0`: `packages/shared` (28), `apps/api` (73 em 59 arquivos), `apps/web` (3), `tools` (7) e `check-no-float`.
