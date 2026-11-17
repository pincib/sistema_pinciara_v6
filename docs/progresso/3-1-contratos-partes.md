# Etapa 3.1 — Contratos e partes

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 3.1"`

## O que foi feito
- Criada migração `0015_contratos.ts` com `public.contratos` e `public.contrato_inquilinos`:
  - Status (`pendente`, `ativo`, `em_renovacao`, `encerrado`, `rescindido`), valores em `bigint` centavos, taxa em pontos-base, dia de vencimento (`1..31`), `CHECK (fim >= inicio)`, gatilhos de código `CT` imutável e atualização otimista de `versao`.
  - Trigger `CONSTRAINT DEFERRABLE INITIALLY DEFERRED` (`fn_validar_inquilinos_contrato`) com `pg_advisory_xact_lock` garantindo que contratos `ativo`/`em_renovacao` tenham ≥ 1 inquilino ativo com partes somando exatamente `10000` pontos-base.
- Implementado módulo `ContratosModule` (`contratos.manifesto.ts`, `contratos.repository.ts`, `contratos.service.ts`, `contratos.controller.ts`):
  - `GET/POST/PATCH/DELETE /api/v1/contratos`, `PUT /api/v1/contratos/:id/inquilinos` e `POST /api/v1/contratos/:id/ativar`.
  - Recusa imóveis ou pessoas com `pendente = true`, exige papel `inquilino` em todas as partes, atualiza `imoveis.locado` na mesma transação e bloqueia exclusão com dependências (`409 DEPENDENCIA`).
- Registrado `ContratosLixeiraBuscaExportProvider` integrando contratos à lixeira, busca global, busca exata por código (`GET /cadastros/codigos/:codigo`) e exportações XLSX/PDF/CSV (`GET /exportacoes/contratos`).

## Arquivos principais
- `packages/shared/src/contratos.schemas.ts` e `packages/shared/src/index.ts`
- `apps/api/db/migrations/0015_contratos.ts` e `apps/api/db/types.ts`
- `apps/api/src/contratos/` (`contratos.manifesto.ts`, `contratos.repository.ts`, `contratos.service.ts`, `contratos.controller.ts`, `contratos-lixeira-busca-export.provider.ts`, `contratos.module.ts`)
- `apps/api/src/app.module.ts`
- `apps/api/test/integracao/0017_contratos.test.ts`

## Testes
- Integração `0017_contratos.test.ts`: CHECKs diretos no banco, bloqueio de imóvel pendente, nascimento como `pendente` (`CT00001`), recusa de ativação sem inquilino/papel/10000 pb, ativação sincronizando `imoveis.locado`, concorrência em `PUT /inquilinos`, busca por código, exportação CSV e lixeira/restauração.
- Comandos rodados: `pnpm db:migrar`, `pnpm qualidade` → **68 testes passando**, zero violações.

## Decisões tomadas nesta etapa
- Contrato nasce `pendente` sem exigir partes na criação inicial, passando pela validação `DEFERRABLE` no banco assim que ativado (ou antes se já informado).

## Pendências e riscos
- Nenhuma pendência bloqueante.

## Fora de escopo (não feito de propósito)
- Garantias (3.2), índices e reajuste (3.3), eventos e rescisão (3.4) e PDFs de contrato (3.5).
