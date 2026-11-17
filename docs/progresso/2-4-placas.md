# Etapa 2.4 — Placas com ciclo de vida

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 2.4"`

## O que foi feito
- Criada migração `0012_placas.ts` com `placas`, `placa_movimentos` (append-only por trigger) e `placa_minimos`.
- Garantidas no PostgreSQL as constraints `(estado = 'utilizada') = (imovel_id IS NOT NULL)`, coerência de datas (`data_expiracao >= data_instalacao` e `data_remocao >= data_instalacao`), código `PC` imutável e `versao` otimista.
- Implementado módulo `PlacasModule` (`MANIFESTO_PLACAS` dependente de `cadastros`), com CRUD, movimentação transacional com trava de versão (`POST /placas/:id/mover` → `409 CONFLITO_VERSAO`), listagem de movimentos (`GET /placas/:id/movimentos`), configuração de mínimos (`GET/PUT /placas/minimos`) e criação automática de faltantes (`POST /placas/minimos/criar-faltantes` serializada por advisory lock).
- Adicionada listagem de placas utilizadas no imóvel (`GET /imoveis/:id/placas`) com `cadastros.ler`, respeitando desligamento do módulo `placas`.
- Registrada `placa` na Lixeira e Busca global via `PlacaLixeiraBuscaProvider`.

## Arquivos principais
- `apps/api/db/migrations/0012_placas.ts` e `apps/api/db/types.ts`
- `packages/shared/src/placas.schemas.ts` e `index.ts`
- `apps/api/src/placas/` (`placas.manifesto.ts`, `placas.module.ts`, `placas.repository.ts`, `placas.service.ts`, `placas.controller.ts`, `placa-lixeira-busca.provider.ts`)
- `apps/api/src/cadastros/imoveis/` (`imoveis.controller.ts`, `imoveis.service.ts`, `imoveis.repository.ts`) e `cadastros.manifesto.ts`
- `apps/api/src/app.module.ts`
- `apps/api/test/integracao/0012_placas.test.ts`

## Testes
- Unitários: 39 passando
- Contrato de rotas: 2 passando
- Integração API: 21 passando contra `pinciara_test`
- Comandos rodados: `pnpm db:desfazer-ultima`, `pnpm db:migrar`, `pnpm qualidade` → **63 testes passando**

## Decisões tomadas nesta etapa
- Assim como `auditoria` (`0006`), `placa_movimentos` (tabela histórica append-only protegida por `BEFORE TRUNCATE`) não possui FKs de entrada a partir de tabelas mutáveis (`usuarios`, `placas`, `imoveis`), evitando que `TRUNCATE ... CASCADE` em testes anteriores dispare a trigger append-only.

## Pendências e riscos
- A FK opcional de `placas.foto_anexo_id` para `anexos(id)` poderá ser ligada a partir da etapa 2.5 (`0013_anexos`).

## Fora de escopo (não feito de propósito)
- Anexos / Drive (etapa 2.5).
