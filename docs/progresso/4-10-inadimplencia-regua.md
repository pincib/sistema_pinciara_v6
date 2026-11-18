# Etapa 4.10 — Inadimplência (aging) e régua simulada

## Resumo
Implementada a consulta de aging em 6 faixas (`1-5`, `6-15`, `16-30`, `31-60`, `61-120`, `121+` dias de atraso) com cálculo atualizado de encargos via `calcularEncargos`, e a régua simulada de cobrança (`regua_notificacoes`, `0027_regua_notificacoes`) garantida por `CHECK (status = 'simulado')`, `CHECK (enviado_realmente = false)` e índice único `(cobranca_id, etapa)`. Nenhuma função ou biblioteca de envio externo foi implementada.

## Entregas principais
- **Migração `apps/api/db/migrations/0027_regua_notificacoes.ts`:** tabela `regua_notificacoes` com restrições de banco impedindo qualquer registro marcado como realmente enviado e evitando duplicidade por etapa (`D-5`, `D0`, `D+3`, `D+10`).
- **Serviço e API (`ReguaService`, `ReguaController`):**
  - `GET /api/v1/financeiro/inadimplencia` (`financeiro.ler`): consolida cobranças em aberto vencidas por faixa de aging e calcula encargos atualizados.
  - `POST /api/v1/financeiro/regua/executar` (`financeiro.escrever`): gera mensagens simuladas idempotentes nas etapas `D-5`, `D0`, `D+3`, `D+10`.
  - `GET /api/v1/financeiro/regua` (`financeiro.ler`): lista notificações simuladas geradas.
- **Testes:** `apps/api/vitest.config.ts` ajustado para `pool: "threads"` mantendo execução estável no Windows.

## Verificação
- `pnpm db:migrar`: migração `0027_regua_notificacoes` aplicada.
- `pnpm qualidade`: Biome, TypeScript, 86 testes (incluindo `test/integracao/0031_inadimplencia_regua.test.ts` comprovando erro SQL em `enviado_realmente = true`, aging nas 6 faixas e idempotência da régua) e `check-no-float` aprovados.
