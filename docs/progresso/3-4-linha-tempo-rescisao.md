# Etapa 3.4 — Linha do tempo append-only, aditivos e rescisão

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 3.4"`

## O que foi feito
- Criada migração `0018_contrato_eventos.ts` com tabela imutável append-only `public.contrato_eventos` (`criado`, `ativacao`, `garantia`, `aditivo`, `reajuste`, `renovacao`, `rescisao`, `status`), bloqueando `UPDATE`, `DELETE` e `TRUNCATE` por trigger (`fn_bloquear_mutacao_append_only`) e validando existência do contrato no `BEFORE INSERT`.
- Implementado cálculo puro da Lei 8.245/91 art. 4º em `rescisao-calculo.ts` (`multa integral × dias que faltam ÷ dias do contrato`, com fim do contrato inclusivo e arredondamento meio-centavo para cima em `bigint`).
- Implementados `ContratoEventosRepository` e `ContratoEventosService` e adicionadas as rotas no `ContratosController` e `contratos.manifesto.ts`:
  - `POST /api/v1/contratos/:id/aditivos` — atualiza prazo/aluguel/condições com trava otimista `versao` e grava evento `aditivo`.
  - `POST /api/v1/contratos/:id/rescisao/simulacao` — calcula acerto proporcional sem escrever no banco.
  - `POST /api/v1/contratos/:id/rescisao` — trava contrato, grava evento `rescisao`, altera status para `rescindido` e libera flag `locado` do imóvel.
  - `GET /api/v1/contratos/:id/linha-do-tempo` — lista eventos cronológicos imutáveis (`criado`, `ativacao`, `garantia`, `aditivo`, `reajuste`, `rescisao`).
- Integradas emissões automáticas de eventos nas transações de criação, ativação, garantia e reajuste.

## Arquivos principais
- `packages/shared/src/contratos.schemas.ts`
- `apps/api/db/migrations/0018_contrato_eventos.ts` e `apps/api/db/types.ts`
- `apps/api/src/contratos/eventos/` (`rescisao-calculo.ts`, `contrato-eventos.repository.ts`, `contrato-eventos.service.ts`)
- `apps/api/src/contratos/` (`contratos.repository.ts`, `contratos.service.ts`, `garantias.service.ts`, `reajustes/indices-reajustes.service.ts`, `contratos.controller.ts`, `contratos.manifesto.ts`, `contratos.module.ts`)
- `apps/api/test/integracao/0020_eventos_rescisao.test.ts`

## Testes
- Integração `0020_eventos_rescisao.test.ts`: bloqueio de `UPDATE`/`DELETE` direto em `contrato_eventos`, aditivo alterando vigência/aluguel, simulação sem gravação no dia 1 e no último dia batendo com cálculo manual exato, e rescisão efetiva liberando o imóvel.
- Comandos rodados: `pnpm db:migrar`, `pnpm qualidade` → **71 testes passando**, zero violações.

## Decisões tomadas nesta etapa
- Seguindo padrão de `auditoria` e `placa_movimentos`, `contrato_eventos` não possui FK cascateável para que `TRUNCATE ... CASCADE` em limpezas de tabelas mutáveis nos testes não dispare o gatilho `BEFORE TRUNCATE`; a integridade do `contrato_id` é garantida no `BEFORE INSERT`.

## Pendências e riscos
- Nenhuma pendência bloqueante.

## Fora de escopo (não feito de propósito)
- PDFs de modelo de contrato editável e carta de reajuste (3.5).
