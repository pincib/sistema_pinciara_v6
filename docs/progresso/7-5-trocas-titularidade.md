# Etapa 7.5 — Trocas de Titularidade

## Entrega Realizada
- Criada migração `apps/api/db/migrations/0041_trocas_titularidade.ts` (`trocas_titularidade` com `CHECK (estado <> 'indeferida' OR length(trim(coalesce(justificativa, ''))) >= 3)`) e atualizados os tipos em `apps/api/db/types.ts`.
- Adicionados schemas `CriarTrocaTitularidadeSchema`, `FiltroTrocasTitularidadeSchema` e `AlterarStatusTrocaTitularidadeSchema` em `packages/shared/src/operacoes.schemas.ts`.
- Implementados `TrocasRepository`, `TrocasService` e `TrocasController` em `apps/api/src/operacoes/trocas/` e registradas as rotas `GET/POST /trocas-titularidade` e `PATCH /trocas-titularidade/:id/status` em `MANIFESTO_OPERACOES` e `OperacoesModule`:
  - Transições estritamente progressivas (`pendente -> em_andamento | concluida | indeferida`, `em_andamento -> concluida | indeferida`), rejeitando qualquer retorno ou mudança a partir de estados terminais (`422 REGRA_NEGOCIO`).
  - `indeferida` exige justificativa ≥ 3 caracteres na validação e no banco.
- Teste de integração TDD em `apps/api/test/integracao/0048_trocas_titularidade.test.ts`.

## Verificação
- `pnpm db:migrar` aplicou `0041_trocas_titularidade`.
- `pnpm qualidade` passou integralmente com saída `0`: `packages/shared` (28), `apps/api` (72 em 58 arquivos), `apps/web` (3), `tools` (7) e `check-no-float`.
