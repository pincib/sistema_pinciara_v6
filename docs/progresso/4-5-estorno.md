# Etapa 4.5 — Estorno de baixa

## Resumo
Implementado o estorno de baixas (`POST /api/v1/financeiro/baixas/:id/estorno`, permissão `financeiro.gerenciar`) sem exclusão física, exigindo motivo (mínimo 3 caracteres), restaurando o status da cobrança para `aberta` ou `atrasada` conforme o vencimento efetivo, estornando créditos excedentes não utilizados, gravando linha inversa (`estorno`) no razão e bloqueando estorno caso exista repasse já transferido (`C4`).

## Entregas principais
- **Contrato (`packages/shared/src/financeiro.schemas.ts`):** `EstornarBaixaSchema` exigindo `motivo` entre 3 e 500 caracteres.
- **Serviço e controlador (`BaixasService.estornarBaixa`, `BaixasController`):**
  - Bloqueia baixa e cobrança com `FOR UPDATE`.
  - Verifica se há repasse `transferido` vinculado à cobrança (`C4`, via `repasses`) e bloqueia o estorno com erro claro; cancela eventuais repasses ainda em `previsto` ou `autorizado`.
  - Mantém o registro da baixa com `status = 'estornada'`, `motivo_estorno`, `estornado_em` e `estornado_por`.
  - Retorna cobrança a `atrasada` (vencimento < data de hoje em São Paulo) ou `aberta`.
  - Grava lançamento inverso no razão (`tipo = 'estorno'`) e evento `acao = 'estorno'` na auditoria.

## Verificação
- `pnpm qualidade`: Biome, TypeScript, 80 testes (incluindo `test/integracao/0026_estorno.test.ts` validando retorno a `atrasada`/`aberta`, saldo zerado no razão, preservação do histórico, crédito estornado e bloqueio de re-estorno) e `check-no-float` aprovados.
