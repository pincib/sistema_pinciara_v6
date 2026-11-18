# Etapa 4.9 — Despesas

## Resumo
Implementada a tabela `despesas` (`0026_despesas`) com vínculo obrigatório a imóvel (`NOT NULL`), vínculo opcional a favorecido (`favorecido_id`) e contrato obrigatório quando marcada para recobrança (`recobrar`), alerta não bloqueante de duplicidade (`aviso: "possivel_duplicada"`), integração automática com cobranças da competência (`recobrado_de_despesa_id`), baixa/pagamento registrando `despesa_imovel` no razão, cancelamento e geração recorrente mensal preservando o dia de vencimento.

## Entregas principais
- **Migração `apps/api/db/migrations/0026_despesas.ts`:** tabela `despesas`, `CHECK (NOT recobrar OR contrato_id IS NOT NULL)`, FK `fk_cobranca_itens_despesa` e índice único `uq_cobranca_itens_recobrado_despesa`.
- **Serviço e API (`DespesasService`, `DespesasController`):**
  - `GET /api/v1/financeiro/despesas` (`financeiro.ler`).
  - `POST /api/v1/financeiro/despesas` (`financeiro.escrever`): valida imóvel/contrato, sinaliza `aviso: "possivel_duplicada"` por `(imovel_id, categoria, competencia, valor_centavos)` sem bloquear e inclui rubrica `recobranca_despesa` caso já haja cobrança aberta na competência.
  - `POST /api/v1/financeiro/despesas/:id/pagar` (`financeiro.escrever`): liquida e grava `despesa_imovel` no razão.
  - `POST /api/v1/financeiro/despesas/:id/cancelar` (`financeiro.escrever`): exige motivo e remove rubrica ainda não paga.
  - `POST /api/v1/financeiro/despesas/recorrentes` (`financeiro.escrever`): replica meses preservando `dia_vencimento` via `calcularDataVencimentoBase`.
- **CobrancasRepository:** passa a anexar automaticamente despesas com `recobrar = true` existentes ao gerar novas cobranças da competência.

## Verificação
- `pnpm db:migrar`: migração `0026_despesas` aplicada.
- `pnpm qualidade`: Biome, TypeScript, 85 testes (incluindo `test/integracao/0030_despesas.test.ts` e regressão em cadastros/importações/garantias com `favorecido_id`) e `check-no-float` aprovados.
