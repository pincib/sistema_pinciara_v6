# Etapa 4.2 — Geração mensal de cobranças (idempotente), pro rata e rubricas

## Resumo
Implementadas as tabelas `cobrancas` e `cobranca_itens` (migração `0021_cobrancas`), cálculo puro de aluguel proporcional por dias inclusivos (`calcularAluguelProRataCompetencia`), geração idempotente em massa por competência sob proteção de unicidade (`UNIQUE (contrato_id, competencia)` + `ON CONFLICT DO NOTHING`) e inclusão de rubricas avulsas antes do pagamento.

## Entregas principais
- **Migração `apps/api/db/migrations/0021_cobrancas.ts` e `apps/api/db/types.ts`:**
  - `cobrancas`: `contrato_id`, `competencia` (`YYYY-MM`), `vencimento_base`, `vencimento_efetivo`, `valor_nominal_centavos`, `status` (`aberta`, `atrasada`, `paga`, `cancelada`), `versao` (`trg_cobrancas_versao`).
  - `cobranca_itens`: `cobranca_id`, `tipo`, `descricao`, `valor_centavos > 0`, `repassavel`, `recobrado_de_despesa_id`.
- **Domínio e API (`apps/api/src/financeiro/cobrancas/`):**
  - `pro-rata.ts`: cálculo com `arredondarMeioCentavoParaCima`, tratando vigência parcial (início e fim inclusivos) sem ponto flutuante.
  - `POST /api/v1/financeiro/competencias/:comp/gerar-cobrancas` (`financeiro.gerenciar`): filtra contratos ativos elegíveis (sem pendências cadastrais de imóvel/inquilino), calcula vencimento efetivo via `FeriadosService`, insere de modo idempotente sob concorrência e registra linha de aluguel + auditoria.
  - `GET /api/v1/financeiro/cobrancas` e `GET /api/v1/financeiro/cobrancas/:id` (`financeiro.ler`).
  - `POST /api/v1/financeiro/cobrancas/:id/rubricas` (`financeiro.escrever`): permite rubricas apenas quando status é `aberta` ou `atrasada`, recalculando `valor_nominal_centavos`.
  - `FinanceiroExportacaoProvider`: exportação `cobrancas` via `/api/v1/exportacoes/cobrancas`.

## Verificação
- `pnpm db:migrar`: migração `0021_cobrancas` aplicada.
- `pnpm qualidade`: Biome, TypeScript, 74 testes (incluindo `test/integracao/0023_cobrancas.test.ts` com chamadas concorrentes simultâneas, pro rata dia 16/fim inclusivo e bloqueio de rubrica pós-pagamento) e `check-no-float` aprovados.
