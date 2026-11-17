# Etapa 4.6 — Razão com hash encadeado, imutabilidade e verificação

## Resumo
Blindada a imutabilidade da tabela `razao` no PostgreSQL com triggers `BEFORE UPDATE/DELETE/TRUNCATE`, expostos os endpoints de consulta e auditoria matemática da cadeia (`GET /api/v1/financeiro/razao` e `GET /api/v1/financeiro/razao/verificacao`), provedor de exportação `"razao"` e comando CLI `pnpm verificar:razao`.

## Entregas principais
- **Migração `apps/api/db/migrations/0023_razao_imutavel.ts`:**
  - `trg_razao_nao_muda_row` e `trg_razao_nao_muda_truncate` usando `fn_bloquear_mutacao_append_only()`.
- **API e exportação (`RazaoController`, `RazaoService`, `FinanceiroExportacaoProvider`):**
  - `GET /api/v1/financeiro/razao` (`financeiro.ler`): lista lançamentos por competência/tipo com paginação e `saldo_atual_centavos`.
  - `GET /api/v1/financeiro/razao/verificacao` (`financeiro.gerenciar`): recalcula sequência contínua, saldos acumulados e SHA-256 encadeado.
  - Exportação `razao` em XLSX/PDF/CSV registrada em `ExportacoesService`.
- **CLI (`tools/verificar-razao.ts` e `package.json`):**
  - `pnpm verificar:razao`: valida cadeia e sai com código `1` em caso de adulteração.

## Verificação
- `pnpm db:migrar`: migração `0023_razao_imutavel` aplicada.
- `pnpm verificar:razao`: verificado.
- `pnpm qualidade`: Biome, TypeScript, 81 testes (incluindo `test/integracao/0027_razao.test.ts` testando `UPDATE/DELETE/TRUNCATE` bloqueados, verificação da cadeia e simulação de adulteração detectada por API e CLI) e `check-no-float` aprovados.
