# Etapa 0.3 — Ferramenta `check-no-float`

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 0.3"`

## O que foi feito
- Criado `tools/check-no-float.ts` varrendo `apps/api/src`, `packages/shared/src`, `apps/web/src` e `apps/api/db/migrations` em busca de `parseFloat`, `Number(`, `.toFixed(`, `Math.round(` e colunas `*_centavos` com `float`, `real`, `double`, `numeric` ou `decimal`.
- Adicionado suporte a exceções explícitas com comentário `// dinheiro-ok: motivo` ou `-- dinheiro-ok: motivo`.
- Criada suíte `tools/check-no-float.test.ts` e configuração `tsconfig.tools.json` para incluir `tools/` no `pnpm typecheck` e `pnpm test`.
- Adicionado script raiz `check:float` executando diretamente em Node 24 (`node tools/check-no-float.ts`).

## Arquivos principais
- `tools/check-no-float.ts` — analisador estático anti-float monetário
- `tools/check-no-float.test.ts` — testes com amostra inválida, amostra segura e varredura em diretório temporário
- `tsconfig.tools.json` — configuração TypeScript para `tools/`
- `package.json` — scripts `typecheck`, `test` e `check:float`

## Testes
- Unitários: 24 passando no total (21 em `packages/shared` + 3 em `tools/check-no-float.test.ts`)
- Integração: N/A
- Comandos rodados: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm check:float` → todos verdes

## Decisões tomadas nesta etapa
- Regex de coluna `*_centavos` delimitada por `[^,\n;)]*` para não cruzar vírgulas entre colunas na mesma instrução `CREATE TABLE` (ex.: `valor_centavos bigint, metragem numeric(10,2)`).
- Configurado `"types": ["node"]` em `tsconfig.tools.json` por exigência do TypeScript 7.

## Pendências e riscos
- Nenhum bloqueio aberto. Limitação conhecida: definições SQL que quebrem coluna e tipo em linhas distintas não são capturadas por regra linha a linha; mitigado pela convenção de DDL em linha por coluna e revisão.

## Fora de escopo (não feito de propósito)
- Pipeline CI do GitHub Actions (etapa 0.9).
