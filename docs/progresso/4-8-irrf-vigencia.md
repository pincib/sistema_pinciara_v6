# Etapa 4.8 — IRRF por vigência (`P2`)

## Resumo
Carregada a tabela progressiva de IRRF da vigência `2024-02-01` importada da v5 (`apps/api/db/seeds/irrf.ts`, marcada como a validar com o contador — `P2`), implementado o cálculo por vigência da data do pagamento em `IrrfService` (isentando PJ e falhando explicitamente com `IRRF_SEM_VIGENCIA` quando não há vigência cadastrada), e expostas as rotas `GET/PUT /api/v1/financeiro/irrf-faixas`.

## Entregas principais
- **Migração `apps/api/db/migrations/0024_irrf_seed_2024_02.ts` e semente `apps/api/db/seeds/irrf.ts`:**
  - Carga das 5 faixas vigentes a partir de `2024-02-01`.
- **Serviço e API (`IrrfService`, `IrrfController`):**
  - `calcularIrrf`: seleciona `MAX(vigencia_inicio) <= dataPagamento`, recusa com `REGRA_NEGOCIO (IRRF_SEM_VIGENCIA)` se inexistente, aplica alíquota em pontos-base + dedução com arredondamento meio centavo para cima e isenta `PJ`.
  - `GET /api/v1/financeiro/irrf-faixas` (`financeiro.ler`): lista faixas por vigência com `aviso_validacao` (`P2`).
  - `PUT /api/v1/financeiro/irrf-faixas` (`gestor`): cadastra nova vigência como linhas novas sem alterar históricos anteriores.

## Verificação
- `pnpm db:migrar`: migração `0024_irrf_seed_2024_02` aplicada.
- `pnpm qualidade`: Biome, TypeScript, 82 testes (incluindo `test/integracao/0028_irrf.test.ts`) e `check-no-float` aprovados.
