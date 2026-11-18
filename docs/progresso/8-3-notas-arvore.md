# Etapa 8.3 — Notas em Árvore, Blocos Validados e Versões Imutáveis

## Entrega Realizada
- Criada migração `apps/api/db/migrations/0044_notas.ts` (`notas` com self-FK `parent_id ON DELETE RESTRICT`, `arquivado_em`, trigger de versão; `nota_versoes` append-only com trigger de validação de existência na inserção e bloqueio contra `UPDATE/DELETE/TRUNCATE`) e atualizados os tipos em `apps/api/db/types.ts`.
- Adicionados schemas `TiptapDocSchema`, `TiptapNodeSchema`, `CriarNotaSchema`, `AtualizarNotaSchema`, `MoverNotaSchema`, `FavoritarNotaSchema` e `FiltroNotasSchema` em `packages/shared/src/produtividade.schemas.ts`.
- Implementados `NotasRepository`, `NotasService`, `NotasController` e provedor `nota` em `ProdutividadeProviders` registrados em `MANIFESTO_PRODUTIVIDADE` e `ProdutividadeModule`:
  - Validação estrita de blocos Tiptap na escrita; snapshots imutáveis gravados a cada criação/edição/restauração de versão.
  - Movimento na árvore com prevenção de ciclos via CTE recursiva.
  - Exclusão lógica e restauração pela lixeira preservando `arquivado_em IS NOT NULL` nos descendentes (filhos arquivados de propósito não são reativados ao restaurar o pai).
- Teste de integração TDD em `apps/api/test/integracao/0051_notas.test.ts`.

## Verificação
- `pnpm db:migrar` aplicou `0044_notas`.
- `pnpm qualidade` passou integralmente com saída `0`: `packages/shared` (28), `apps/api` (75 em 61 arquivos), `apps/web` (3), `tools` (7) e `check-no-float`.
