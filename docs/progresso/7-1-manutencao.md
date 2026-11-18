# Etapa 7.1 — Manutenção (Orçamentos, Teto, Recorrência e Reembolso)

## Entrega Realizada
- Criada migração `apps/api/db/migrations/0037_manutencoes.ts` (tabelas `manutencoes` com código `MA...`, `imovel_id NOT NULL`, `contrato_id`, `responsavel_custo`, `teto_aplicado_centavos` padrão `50000` e `recorrente`; `manutencao_orcamentos` com índice `uq_manutencao_orcamento_aprovado` garantindo no máximo um orçamento aprovado por chamado) e tipos atualizados em `apps/api/db/types.ts`.
- Adicionados schemas de validação em `packages/shared/src/operacoes.schemas.ts` e incluída a listagem `manutencoes` em `packages/shared/src/exportacoes.schemas.ts`.
- Implementado `OperacoesModule` com `MANIFESTO_OPERACOES`, `OperacoesProviders` (lixeira, busca global e exportação), `ManutencoesController`, `ManutencoesService` e `ManutencoesRepository`:
  - Detecção de recorrência quando imóvel + categoria atingem ≥ 3 chamados em janela de 6 meses (com relógio injetável).
  - Orçamentos ≤ teto aprovado (`50000` centavos por padrão, alterável apenas com `operacoes.gerenciar` / gestor) aprovam automaticamente o chamado (`aprovada`). Orçamentos acima do teto colocam em `aguardando_aprovacao` e bloqueiam `iniciar`.
  - `POST /manutencoes/:id/aprovacao` aprova orçamento acima do teto exigindo justificativa ≥ 3 caracteres.
  - `POST /manutencoes/:id/concluir` cria em transação única a despesa ao fornecedor (`DespesasService.criarNaTransacao`) e, quando `responsavel_custo = 'inquilino'`, garante o lançamento de reembolso na cobrança da competência (`CobrancasService.garantirReembolsoManutencaoNaTransacao`).
- Teste de integração TDD em `apps/api/test/integracao/0044_manutencoes.test.ts`.

## Verificação
- `pnpm db:migrar` aplicou `0037_manutencoes`.
- `pnpm qualidade` passou integralmente com saída `0`: `packages/shared` (28), `apps/api` (68 em 54 arquivos, incluindo `0044_manutencoes.test.ts` e `rotas-permissoes.test.ts`), `apps/web` (3), `tools` (7) e `check-no-float`.
