# Etapa 7.4 — Tributos e IPTU Parcelado

## Entrega Realizada
- Criada migração `apps/api/db/migrations/0040_tributos_imovel.ts` (`tributos_imovel` com `UNIQUE (imovel_id, tipo, exercicio, numero_cota)`) e atualizados os tipos em `apps/api/db/types.ts`.
- Adicionados schemas `CriarTributoSchema`, `FiltroTributosSchema`, `CriarIptuParceladoSchema` e `RelatorioTributosQuerySchema` em `packages/shared/src/operacoes.schemas.ts`.
- Implementados `TributosRepository`, `TributosService` e `TributosController` em `apps/api/src/operacoes/tributos/` e registradas as rotas em `MANIFESTO_OPERACOES` e `OperacoesModule`:
  - `POST /tributos/iptu-parcelado` divide o total em centavos usando `parcelar()` (`Dinheiro`), distribuindo centavos residuais nas primeiras cotas e avançando competências e vencimentos por mês.
  - Conflitos de unicidade retornam `422 REGRA_NEGOCIO`.
  - `GET /tributos/relatorio.csv` reutiliza `gerarCsvExportacao` produzindo CSV RFC 4180 separado por `;` com decimais separados por vírgula e neutralização de fórmulas.
- Teste de integração TDD em `apps/api/test/integracao/0047_tributos_iptu.test.ts`.

## Verificação
- `pnpm db:migrar` aplicou `0040_tributos_imovel`.
- `pnpm qualidade` passou com saída `0`: `packages/shared` (28), `apps/api` (71 em 57 arquivos), `apps/web` (3), `tools` (7) e `check-no-float`.
