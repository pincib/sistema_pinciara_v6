# Etapa 3.3 — Índices econômicos e reajuste contratual

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 3.3"`

## O que foi feito
- Criada migração `0017_indices_reajustes.ts` com `public.indices_economicos` (`UNIQUE (indice, competencia)`) e `public.reajustes` (`UNIQUE (contrato_id, competencia)`, valores em `bigint` centavos e variações em pontos-base inteiros).
- Implementada regra pura de cálculo (`reajuste-calculo.ts`) reutilizando `@pinciara/shared` (`arredondarMeioCentavoParaCima`, `calcularAniversarioReajuste`):
  - Aplica variação com arredondamento meio-centavo para cima (`10%` sobre `R$ 1.000,00` = `R$ 1.100,00`).
  - Proteção padrão contra deflação (`permitir_deflacao = false` mantém o aluguel anterior e marca `deflacao_bloqueada: true`).
  - Ajuste de data-base `29/02 -> 28/02` em ano não bissexto na projeção de aniversários.
- Implementados `IndicesReajustesRepository`, `IndicesReajustesService`, `IndicesEconomicosController` (`GET/POST /api/v1/indices-economicos`) e rotas em `ContratosController` (`GET /api/v1/contratos/a-reajustar?horizonte=60`, `POST /api/v1/contratos/:id/reajustes`), registradas em `contratos.manifesto.ts`.

## Arquivos principais
- `packages/shared/src/contratos.schemas.ts`
- `apps/api/db/migrations/0017_indices_reajustes.ts` e `apps/api/db/types.ts`
- `apps/api/src/contratos/reajustes/` (`reajuste-calculo.ts`, `indices-reajustes.repository.ts`, `indices-reajustes.service.ts`, `indices-economicos.controller.ts`)
- `apps/api/src/contratos/` (`contratos.controller.ts`, `contratos.manifesto.ts`, `contratos.module.ts`)
- `apps/api/test/integracao/0019_indices_reajuste.test.ts`

## Testes
- Integração `0019_indices_reajuste.test.ts`: cadastro e listagem nos 4 índices (`IGP-M`, `IPCA`, `IVAR`, `INPC`), `10%` sobre `R$ 1.000,00` = `R$ 1.100,00`, arredondamento meio-centavo, proteção contra deflação (e flag `permitir_deflacao`), unicidade na competência, `29/02 -> 28/02` e projeção `/a-reajustar?horizonte=60` com relógio determinístico.
- Comandos rodados: `pnpm db:migrar`, `pnpm qualidade` → **70 testes passando**, zero violações.

## Decisões tomadas nesta etapa
- `indices_economicos` aceita `variacao_pb` mensal e `acumulado_12m_pb` opcional, usando `acumulado_12m_pb ?? variacao_pb` no reajuste sem jamais assumir `0%` silenciosamente quando não cadastrado.

## Pendências e riscos
- Nenhuma pendência bloqueante.

## Fora de escopo (não feito de propósito)
- Linha do tempo append-only, aditivos e rescisão (3.4) e geração de PDFs (3.5).
