# Etapa 8.4 — Tabelas Livres (Esquema Tipado e CSV sem Float)

## Entrega Realizada
- Criada migração `apps/api/db/migrations/0045_tabelas_livres.ts` (`tabelas_livres` com `esquema` JSONB e `tabela_livre_linhas` com trava de versão) e atualizados os tipos em `apps/api/db/types.ts`.
- Adicionados schemas `ColunaTabelaLivreSchema`, `CriarTabelaLivreSchema`, `AtualizarTabelaLivreSchema`, `AtualizarEsquemaTabelaLivreSchema`, `CriarLinhaTabelaLivreSchema`, `AtualizarLinhaTabelaLivreSchema` e `ImportarTabelaLivreCsvSchema` em `packages/shared/src/produtividade.schemas.ts`.
- Implementados `TabelasLivresCoercer`, `TabelasLivresRepository`, `TabelasLivresService` e `TabelasLivresController` registrados em `MANIFESTO_PRODUTIVIDADE` e `ProdutividadeModule`:
  - Coerção estrita dos tipos (`texto`, `inteiro`, `dinheiro`, `booleano`, `data`, `selecao`), convertendo moeda via `converterReaisParaCentavos` em strings de centavos sem `float`.
  - Remoção de coluna em `PUT /tabelas-livres/:id/esquema` preserva os dados nas linhas mantendo a coluna como `colunas_removidas` até purga explícita pelo gestor.
  - Importação CSV em 2 etapas reutilizando `parsearCsvImportacao` (`previa` sem escrita no banco e `gravar` transacional) e exportação CSV RFC 4180 com `;` e vírgula reutilizando `gerarCsvExportacao`.
- Teste de integração TDD em `apps/api/test/integracao/0052_tabelas_livres.test.ts`.

## Verificação
- `pnpm db:migrar` aplicou `0045_tabelas_livres`.
- `pnpm qualidade` passou integralmente com saída `0`: `packages/shared` (28), `apps/api` (76 em 62 arquivos), `apps/web` (3), `tools` (7) e `check-no-float`.
