# Etapa 9.1 — Atualização Bimestral (Proprietários)

## Entrega Realizada
- Criada migração `apps/api/db/migrations/0046_negocios_atualizacao.ts` e atualizados os tipos em `apps/api/db/types.ts`:
  - Colunas `ativo boolean NOT NULL DEFAULT true` e `inativado_em timestamptz` em `public.imoveis` (expostas também em `ImovelDto`).
  - Tabelas `negocios_ciclos` (índice único parcial garantindo no máximo 1 ciclo aberto), `negocios_cartoes` (`UNIQUE (ciclo_id, proprietario_pessoa_id)`, `versao` gerenciada por trigger `fn_atualiza_versao`), `negocios_contatos` e `jobs_execucoes`.
- Adicionados os schemas Zod `COLUNAS_ATUALIZACAO_BIMESTRAL`, `AbrirCicloBimestralSchema`, `AtualizarCicloBimestralSchema`, `MoverCartaoBimestralSchema` e `ReativarImovelProprietarioSchema` em `packages/shared/src/negocios.schemas.ts`.
- Criados `NegociosModule` (`MANIFESTO_NEGOCIOS`, `AtualizacaoBimestralService`, `NegociosController`) e `JobsModule` (`MANIFESTO_JOBS`, `JobsController`) integrados ao `AppModule`:
  - Endpoints `/negocios/atualizacao/quadro`, `/negocios/atualizacao/ciclo`, `POST /negocios/atualizacao/ciclos`, `PATCH /negocios/atualizacao/ciclo`, `POST /negocios/atualizacao/cartoes/:id/mover` e `POST /negocios/atualizacao/proprietarios/:id/reativar-imoveis`.
  - Job cron idempotente `POST /jobs/ciclo-bimestral` protegido por `@SomenteCron()` (`Authorization: Bearer <CRON_SECRET>`) registrando execuções em `jobs_execucoes`.
  - Regra transacional de `retirado` exigindo `confirmado: true`, recusando com `422 IMOVEL_COM_CONTRATO_ATIVO` sem alterar nada se houver contrato ativo/em renovação, inativando os imóveis do proprietário na mesma transação e exigindo reativação individual sem reativar sozinho ao retornar de `retirado`.
- Teste TDD em `apps/api/test/integracao/0055_negocios_atualizacao.test.ts`.

## Verificação
- `pnpm db:migrar` aplicou `0046_negocios_atualizacao`.
- `pnpm qualidade` aprovado com código `0`: `biome check .` (`405` arquivos), `typecheck`, `117` testes passando (`packages/shared` `28`, `apps/api` `79` em `65` arquivos, `apps/web` `3`, `tools` `7`) e `check-no-float` sem violações.
