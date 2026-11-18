# Etapa 4.11 — Fechamento de mês com trava no banco (`C6`)

## Resumo
Implementada a tabela `fechamentos_mes` (`0028_fechamentos_mes`) com triggers de competência fechada (`MES_FECHADO`, HTTP `423`) em todas as 7 tabelas financeiras e ligadas (`cobrancas`, `cobranca_itens`, `baixas`, `repasses`, `despesas`, `razao` e `anexos` vinculados a `despesa`, `C6`), simulação detalhando bloqueios e avisos, fechamento transacional com `FOR UPDATE`, recusa para competência futura e reabertura exclusiva do gestor com motivo de no mínimo 5 caracteres gravando lançamento `ajuste` no razão.

## Entregas principais
- **Migração `apps/api/db/migrations/0028_fechamentos_mes.ts`:**
  - `fechamentos_mes` com `CHECK` garantindo motivo de reabertura `>= 5` caracteres.
  - Função `fn_exigir_mes_aberto` e triggers cobrindo `cobrancas`, `cobranca_itens`, `baixas`, `repasses`, `despesas`, `razao` (INSERT) e `anexos` ligados a `despesa` (`C6`).
- **Serviço e API (`FechamentosService`, `FechamentosController`):**
  - `GET /api/v1/financeiro/fechamentos` (`financeiro.ler`).
  - `GET /api/v1/financeiro/fechamentos/:comp/simulacao` (`financeiro.ler`): lista bloqueios (`COMPETENCIA_FUTURA`, `COBRANCA_PAGA_SEM_REPASSE`, `RAZAO_INCONSISTENTE`) e avisos.
  - `POST /api/v1/financeiro/fechamentos/:comp/fechar` (`financeiro.gerenciar`): bloqueia a linha `FOR UPDATE`, reavalia bloqueios e fecha a competência (`auditoria: fechar_mes`).
  - `POST /api/v1/financeiro/fechamentos/:comp/reabrir` (`gestor`): exige motivo >= 5 caracteres, grava linha `ajuste` no razão e audita (`reabrir_mes`).

## Verificação
- `pnpm db:migrar`: migração `0028_fechamentos_mes` aplicada.
- `pnpm qualidade`: Biome, TypeScript, 87 testes (incluindo `test/integracao/0032_fechamentos.test.ts` validando triggers SQL diretas inclusive em `anexos` de despesa, HTTP `423`, bloqueios de simulação e controle de reabertura por gestor) e `check-no-float` aprovados.
