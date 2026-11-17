# Etapa 3.2 — Garantias do contrato

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 3.2"`

## O que foi feito
- Criada migração `0016_garantias.ts` com tabela `public.garantias` (`fiador`, `caucao`, `seguro_fianca`, `titulo_capitalizacao`, `sem_garantia`; status `pendente`, `ativa`, `liberada`, `acionada`), CHECKs (`chk_garantias_fiador`, `chk_garantias_valor`, `chk_garantias_sem_garantia`), índices e trigger de versão otimista.
- Implementados `GarantiasRepository`, `GarantiasService` e `GarantiasController`:
  - `POST /api/v1/contratos/:id/garantias`: força `sem_garantia` a nascer `pendente`; valida pessoa elegível com papel `fiador` (não pendente) e sincroniza `contratos.fiador_id`; preserva valores monetários em `bigint` centavos; exibe aviso `aviso_regra: "regra a definir"` em `caucao` sem cálculo automático (pendência `P11`).
  - `PATCH /api/v1/garantias/:id`: permite completar posteriormente dados da garantia com trava `409 CONFLITO_VERSAO` e revalidação do fiador/status.
  - `GET /api/v1/garantias/pendencias`: lista contratos sem garantia ativa ou com garantia ainda pendente.
- Registradas rotas em `contratos.manifesto.ts` e `contratos.module.ts`.

## Arquivos principais
- `packages/shared/src/contratos.schemas.ts`
- `apps/api/db/migrations/0016_garantias.ts` e `apps/api/db/types.ts`
- `apps/api/src/contratos/` (`garantias.repository.ts`, `garantias.service.ts`, `garantias.controller.ts`, `contratos.controller.ts`, `contratos.manifesto.ts`, `contratos.module.ts`)
- `apps/api/test/integracao/0018_garantias.test.ts`

## Testes
- Integração `0018_garantias.test.ts`: CHECKs diretos no banco, fila `/garantias/pendencias`, `sem_garantia` nascendo `pendente`, recusa de pessoa sem papel `fiador`, conclusão posterior via `PATCH` com `409 CONFLITO_VERSAO`, bloqueio `DEPENDENCIA` ao excluir fiador vinculado e resposta de caução em string de centavos com aviso `P11`.
- Comandos rodados: `pnpm db:migrar`, `pnpm qualidade` → **69 testes passando**, zero violações.

## Decisões tomadas nesta etapa
- Conforme pendência `P11`, garantias do tipo `caucao` não aplicam cálculo automático de correção/devolução nesta versão e sinalizam `aviso_regra: "regra a definir"`.

## Pendências e riscos
- **P11:** Regra de devolução e correção monetária da caução permanece aberta até definição com o usuário.

## Fora de escopo (não feito de propósito)
- Índices econômicos e reajuste contratual (3.3).
