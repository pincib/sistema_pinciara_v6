# Etapa 7.2 — Vistoria (Vínculo, Contestação em 5 Dias e Comparação)

## Entrega Realizada
- Criada migração `apps/api/db/migrations/0038_vistorias.ts` (`vistorias` com código `VT...`, `CHECK (tipo NOT IN ('entrada', 'saida') OR contrato_id IS NOT NULL)` e `prazo_contestacao_ate`; `vistoria_itens` com índice único por `(vistoria_id, lower(trim(comodo)), lower(trim(item)))`) e atualizados os tipos em `apps/api/db/types.ts`.
- Adicionados schemas `CriarVistoriaSchema`, `AtualizarVistoriaSchema`, `FiltroVistoriasSchema`, `AdicionarItensVistoriaSchema`, `ContestarVistoriaSchema` e `CompararVistoriasQuerySchema` em `packages/shared/src/operacoes.schemas.ts`.
- Implementados `VistoriasRepository`, `VistoriasService` e `VistoriasController` registrados em `MANIFESTO_OPERACOES` e `OperacoesModule`:
  - `entrada`/`saida` exigem `contrato_id` pertencente ao imóvel; `cautelar`/`rotina` aceitam criação apenas com imóvel.
  - `POST /vistorias/:id/itens` realiza upsert idempotente dos itens por `(comodo, item)` e valida `anexo_ids`.
  - `POST /vistorias/:id/emitir` calcula `prazo_contestacao_ate = laudo + 5 dias corridos` via `RELOGIO_TOKEN`.
  - `POST /vistorias/:id/contestacoes` aceita contestação até o 5º dia corrido e rejeita a partir do 6º dia com `REGRA_NEGOCIO: PRAZO_CONTESTACAO_ENCERRADO`.
  - `GET /vistorias/comparar?entrada=&saida=` pareia cômodo a cômodo e item a item identificando `degradacoes`, `faltantes`, `sem_alteracao` e `novos`.
- Teste de integração TDD em `apps/api/test/integracao/0045_vistorias.test.ts`.

## Verificação
- `pnpm db:migrar` aplicou `0038_vistorias`.
- `pnpm qualidade` passou integralmente com saída `0`: `packages/shared` (28), `apps/api` (69 em 55 arquivos), `apps/web` (3), `tools` (7) e `check-no-float`.
