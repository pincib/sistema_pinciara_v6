# Etapa 4.12 — Grade mensal (derivada)

## Resumo
Implementada a consulta derivada da grade anual (`GET /api/v1/financeiro/grade?ano=`) e a marcação manual (`PUT /api/v1/financeiro/grade/marcas` + migração `0029_grade_marcas`) exclusivamente para competências sem cobrança gerada (`PROP`, `NT`, `DAP`), respeitando também a trava de competência fechada (`trg_grade_marcas_mes_fechado`). Sempre que há cobrança no banco, a célula da grade deriva diretamente do status real da cobrança (`PG`, `aberto`, `atrasado`, `NT` quando cancelada).

## Entregas principais
- **Migração `apps/api/db/migrations/0029_grade_marcas.ts`:** tabela `grade_marcas` (`UNIQUE (contrato_id, competencia)`) com trigger de mês fechado.
- **Serviço e API (`GradeService`, `GradeController`):**
  - `GET /api/v1/financeiro/grade?ano=` (`financeiro.ler`): lista contratos no ano com 12 células mensais derivadas primeiro de `cobrancas` e usando `grade_marcas` ou `sem_cobranca`/`NT` somente na ausência de cobrança.
  - `PUT /api/v1/financeiro/grade/marcas` (`financeiro.escrever`): grava ou remove marca (`PROP`, `NT`, `DAP`) apenas quando não existe cobrança para `(contrato_id, competencia)`.

## Verificação
- `pnpm db:migrar`: migração `0029_grade_marcas` aplicada.
- `pnpm qualidade`: Biome, TypeScript, 88 testes (incluindo `test/integracao/0033_grade_mensal.test.ts` comprovando derivação estrita da cobrança e bloqueio de marcação sobre cobrança existente) e `check-no-float` aprovados.
