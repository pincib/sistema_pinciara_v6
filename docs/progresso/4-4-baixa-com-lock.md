# Etapa 4.4 — Baixa com lock, crédito de contrato e base do razão

## Resumo
Implementada a baixa de cobranças com exclusão mútua via `SELECT ... FOR UPDATE`, índice parcial único no banco para baixas ativas, cálculo de encargos na data do pagamento, rejeição para pagamentos abaixo do devido (`PAGAMENTO_INSUFICIENTE`), registro de excedente em crédito do contrato (`C2`) sem ingresso no repasse, e gravação inicial no livro razão (`recebimento_aluguel`) com base preparada (`C8`).

## Entregas principais
- **Migração `apps/api/db/migrations/0022_baixas_credito_razao.ts`:**
  - `baixas`: com índice único parcial `uq_baixas_cobranca_ativa (cobranca_id) WHERE status = 'ativa'`.
  - `creditos_contrato`: armazena excedente de pagamento vinculado ao contrato (`C2`).
  - `razao`: tabela preparada com `seq`, `saldo_acumulado_centavos`, `hash_anterior`, `hash`.
- **Serviços e API:**
  - `POST /api/v1/financeiro/cobrancas/:id/baixas` (`financeiro.escrever`, `BaixasController`/`BaixasService`): bloqueia a cobrança com `FOR UPDATE`, valida status, apura encargos via `calcularEncargos`, rejeita `< total_devido` (`422`), separa eventual excedente em `creditos_contrato`, atualiza cobrança para `paga`, grava lançamento no `razao` (`RazaoService`) e audita a operação.
  - Ajuste de estabilidade nos testes (`apps/api/vitest.config.ts` e `tools/backup-restaurar.test.ts` com timeouts maiores para hooks DDL).

## Verificação
- `pnpm db:migrar`: migração `0022_baixas_credito_razao` aplicada.
- `pnpm qualidade`: Biome, TypeScript, 79 testes (incluindo `test/integracao/0025_baixas.test.ts` com concorrência `Promise.all`, `PAGAMENTO_INSUFICIENTE`, excedente `C2` e linha do razão) e `check-no-float` aprovados.
