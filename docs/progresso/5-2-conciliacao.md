# Etapa 5.2 — Conciliação bancária

## Resumo
Implementada a tabela `conciliacao_itens` (`0031_conciliacao_itens`) e o fluxo completo de classificação e reconciliação de arquivos bancários: liquidação automática via `BaixasService.registrarBaixa(..., "conciliacao")` usando a mesma regra e trava de encargos da etapa 4.4, detecção de duplicidades (`duplicado`), itens sem correspondência (`nao_localizado`), divergências de valor ou mês fechado (`divergente` sem gravar em competência fechada), ocorrências ignoradas (`ignorado`) e resolução manual com justificativa sem movimentação financeira (`resolvido`).

## Entregas principais
- **Migração `apps/api/db/migrations/0031_conciliacao_itens.ts`:** tabela `conciliacao_itens` com estados `liquidado | duplicado | nao_localizado | divergente | ignorado | resolvido`.
- **Serviço e API (`ConciliacaoService`, `ConciliacaoController`):**
  - `POST /api/v1/conciliacao/arquivos`: localiza cobrança, bloqueia lançamentos em mês fechado (`divergente`), executa baixa via `BaixasService` e grava cada item classificado.
  - `GET /api/v1/conciliacao/itens` (`conciliacao.ler`): listagem paginada por arquivo e status.
  - `POST /api/v1/conciliacao/itens/:id/resolver` (`conciliacao.escrever`): exige justificativa >= 5 caracteres e marca `resolvido` sem gerar lançamento financeiro.

## Verificação
- `pnpm db:migrar`: migração `0031_conciliacao_itens` aplicada.
- `pnpm qualidade`: Biome, TypeScript, 93 testes (incluindo `test/integracao/0035_conciliacao_fluxo.test.ts` testando todos os 6 status, respeito à trava de mês fechado e resolução sem tocar razão/baixas) e `check-no-float` aprovados.
