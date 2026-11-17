# Etapa 0.2 — Pacote `shared-kernel` (núcleo de valores)

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 0.2"`

## O que foi feito
- Implementadas operações monetárias em `bigint` centavos em `packages/shared/src/dinheiro.ts` (`somar`, `subtrair`, `arredondarMeioCentavoParaCima`, `multiplicarPb`, `dividirPorCotas` por maior resto, `parcelar` com residuais nas primeiras parcelas, `converterReaisParaCentavos` e `formatarReais`) sem uso de ponto flutuante.
- Implementados pontos-base em `packages/shared/src/percentual.ts` (`CEM_POR_CENTO_PB = 10000`, `UM_POR_CENTO_PB = 100`, validação de cotas, parser e formatação).
- Implementados utilitários de calendário e competência em `packages/shared/src/datas.ts` (`AAAA-MM`, último dia do mês, regra de dia 29–31 sem antecipar, próximo dia útil considerando feriados, aniversário de reajuste 29/02 → 28/02 e data atual em `America/Sao_Paulo`).
- Implementados `DominioErro`, `STATUS_POR_CODIGO_ERRO` e `mapearErroTriggerPostgres` em `packages/shared/src/erros.ts` cobrindo todos os códigos de `01` §4.2.
- Implementado mascaramento de CPF/CNPJ e sanitização de auditoria em `packages/shared/src/mascaramento.ts`.

## Arquivos principais
- `packages/shared/src/dinheiro.ts` e `packages/shared/src/dinheiro.test.ts`
- `packages/shared/src/percentual.ts` e `packages/shared/src/percentual.test.ts`
- `packages/shared/src/datas.ts` e `packages/shared/src/datas.test.ts`
- `packages/shared/src/erros.ts` e `packages/shared/src/erros.test.ts`
- `packages/shared/src/mascaramento.ts` e `packages/shared/src/mascaramento.test.ts`
- `packages/shared/src/index.ts` — exportações do núcleo compartilhado
- `package.json`, `pnpm-lock.yaml`, `packages/shared/package.json` — adição de `vitest` e `@types/node`

## Testes
- Unitários: 21 passando em 5 arquivos (`dinheiro.test.ts`: 8, `datas.test.ts`: 4, `mascaramento.test.ts`: 4, `percentual.test.ts`: 3, `erros.test.ts`: 2)
- Integração: N/A
- Comandos rodados: `pnpm lint`, `pnpm typecheck`, `pnpm test` → todos verdes

## Decisões tomadas nesta etapa
- Inclusos `converterReaisParaCentavos` (com teste para `"1.500,50"` de `03` §2.3) e `formatarReais` em `dinheiro.ts` usando aritmética pura de `bigint` e strings.
- Aritmética de datas feita em calendário UTC explícito para evitar deslocamento por fuso local em `YYYY-MM-DD`.
- Removido o vínculo gitlink quebrado `docs/v6` (`git rm --cached docs/v6`) no índice raiz conforme `P20`.

## Pendências e riscos
- Nenhum bloqueio aberto nesta etapa.

## Fora de escopo (não feito de propósito)
- Schemas Zod (serão adicionados quando a API for estruturada na etapa 0.5).
- Tabela de feriados em banco e encargos financeiros (etapas 4.1 e 4.3).
