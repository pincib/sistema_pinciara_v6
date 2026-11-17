# Etapa 4.3 — Encargos: função única e simulação sem gravação

## Resumo
Implementada a função única `calcularEncargos` (`apps/api/src/financeiro/encargos.ts`) em aritmética inteira com arredondamento meio centavo para cima (`arredondarMeioCentavoParaCima`) e a rota de simulação somente leitura `GET /api/v1/financeiro/encargos/simulacao`.

## Entregas principais
- **Regra única (`apps/api/src/financeiro/encargos.ts`):**
  - Pagamento na data de vencimento efetivo ou anterior: multa e juros zerados (`diasAtraso = 0`).
  - Pagamento em atraso: multa de 2% uma única vez e juros de 1% ao mês pro rata die (base 30 dias), sem ponto flutuante.
- **API e contratos (`packages/shared/src/financeiro.schemas.ts`, `EncargosController`):**
  - `GET /api/v1/financeiro/encargos/simulacao?cobrancaId=&dataPagamento=` (`financeiro.ler`), retornando valores simulados sem alterar a cobrança.

## Verificação
- `pnpm qualidade`: Biome, TypeScript, 78 testes (incluindo unitários em `test/unit/encargos.test.ts` — R$ 1.000,00 com 10 dias = R$ 20,00 + R$ 3,33 e empate `.5` — e integração em `test/integracao/0024_encargos.test.ts`) e `check-no-float` aprovados.
