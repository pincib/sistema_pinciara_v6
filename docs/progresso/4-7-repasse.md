# Etapa 4.7 — Repasses a proprietários (`P1`, `P12`, `C4`)

## Resumo
Implementada a tabela `repasses` (`0025_repasses`) com trigger que exige cobrança paga e índice único parcial ativo por `(cobranca_id, proprietario_pessoa_id)`, geração automática na baixa em transação com previsão de 5 dias úteis, regra única `P1`/`P12` isolada em `repasse/regra-base.ts`, rateio por maior resto (`dividirPorCotas`) ao centavo, cálculo de IRRF por vigência e pessoa física/jurídica, fluxo `previsto -> autorizado -> transferido` e integração de bloqueio ao estorno após transferência (`C4`).

## Entregas principais
- **Migração `apps/api/db/migrations/0025_repasses.ts`:**
  - Trigger `trg_repasses_cobranca_paga`: bloqueia inserção de repasse ativo se a cobrança não estiver `paga`.
  - Índice único parcial `uq_repasses_cobranca_proprietario (cobranca_id, proprietario_pessoa_id) WHERE status <> 'cancelado'`.
- **Domínio (`apps/api/src/financeiro/repasse/`):**
  - `regra-base.ts` (`P1`/`P12`): base = itens repassáveis + multa + juros (sem não-repassáveis e sem excedente `C2`); taxa de administração incide somente sobre o aluguel e sem taxa mínima (`P12`); rateio exato via `dividirPorCotas`.
  - `RepassesService` & `RepassesController`: `GET /api/v1/financeiro/repasses`, `POST /api/v1/financeiro/repasses/:id/autorizar`, `POST /api/v1/financeiro/repasses/:id/transferir` (grava `repasse_proprietario` no razão), integrados a `BaixasService.registrarBaixa`, `BaixasService.estornarBaixa` (`C4`) e provedor `"repasses"` em `FinanceiroExportacaoProvider`.

## Verificação
- `pnpm db:migrar`: migração `0025_repasses` aplicada.
- `pnpm qualidade`: Biome, TypeScript, 84 testes (incluindo unitário `test/unit/repasse-regra-base.test.ts` e integração `test/integracao/0029_repasses.test.ts` provando invariantes ao centavo, PF vs PJ, trigger SQL, fluxo completo e recusa de estorno pós-transferência) e `check-no-float` aprovados.
