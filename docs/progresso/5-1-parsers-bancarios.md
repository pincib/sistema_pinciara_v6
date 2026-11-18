# Etapa 5.1 — Parsers CNAB 240/400 e OFX

## Resumo
Implementados os parsers puros de retorno bancário (`cnab240.ts`, `cnab400.ts` e `ofx.ts`), as fixtures sintéticas em `apps/api/test/fixtures/`, a tabela `arquivos_bancarios` (`0030_arquivos_bancarios` com unicidade por `hash_sha256`) e o endpoint de upload `POST /api/v1/conciliacao/arquivos`, além da configuração sequencial nos workspaces em `package.json` (`--workspace-concurrency=1`) para estabilidade das execuções.

## Entregas principais
- **Migração `apps/api/db/migrations/0030_arquivos_bancarios.ts`:** tabela `arquivos_bancarios` com `UNIQUE (hash_sha256)`.
- **Parsers puros (`apps/api/src/conciliacao/parsers/`):**
  - `cnab240.ts` e `cnab400.ts`: somente ocorrências `06`, `15` e `17` com valor positivo são marcadas como `candidata_baixa`.
  - `ofx.ts`: conversão monetária estritamente por string sem ponto flutuante; somente `<TRNTYPE>CREDIT</TRNTYPE>` positivo é candidato a baixa.
  - Fixtures sintéticas em `apps/api/test/fixtures/` (`ofx-sintetico.ofx`, `cnab240-sintetico.ret`, `cnab400-sintetico.ret`).
- **Módulo e API (`ConciliacaoModule`, `ConciliacaoController`, `ConciliacaoService`):**
  - `GET /api/v1/conciliacao/arquivos` (`conciliacao.ler`) e `POST /api/v1/conciliacao/arquivos` (`conciliacao.escrever`), recusando reenvio de hash SHA-256 repetido.

## Verificação
- `pnpm db:migrar`: migração `0030_arquivos_bancarios` aplicada.
- `pnpm qualidade`: Biome, TypeScript, 92 testes (incluindo `test/unit/parsers-bancarios.test.ts` e `test/integracao/0034_conciliacao_arquivos.test.ts`) e `check-no-float` aprovados.
