# Etapa 2.3 — Cotas do imóvel: constraint deferrable

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 2.3"`

## O que foi feito
- Criada migração `0011_imovel_proprietarios.ts` com tabela `public.imovel_proprietarios` (`cota_pb > 0`, `ativo`, PK `(imovel_id, pessoa_id)`) e função `fn_validar_cotas_imovel()` ligada por duas triggers `CONSTRAINT ... DEFERRABLE INITIALLY DEFERRED` em `imoveis` e `imovel_proprietarios`.
- Garantido no `COMMIT` real do PostgreSQL que todo imóvel possui ≥ 1 proprietário ativo somando exatamente `10000` pontos-base (com `pg_advisory_xact_lock` por imóvel para serializar concorrência e evitar write-skew).
- Extraído `PessoasService.criarNaTransacao` para permitir criação inline de novos proprietários junto com o imóvel na mesma transação (`POST /imoveis`) sem duplicação de código.
- Implementado `PUT /imoveis/:id/proprietarios` com lock `SELECT ... FOR UPDATE` no imóvel, validação de papel `proprietario`, substituição das cotas e auditoria transacional.

## Arquivos principais
- `apps/api/db/migrations/0011_imovel_proprietarios.ts` e `apps/api/db/types.ts`
- `packages/shared/src/imoveis.schemas.ts`
- `apps/api/src/cadastros/` (`imoveis/*`, `pessoas/pessoas.service.ts`, `cadastros.manifesto.ts`)
- `apps/api/test/integracao/0011_imovel_proprietarios.test.ts`

## Testes
- Unitários: 39 passando
- Contrato de rotas: 2 passando
- Integração API: 20 passando contra `pinciara_test`, provando falha no COMMIT SQL direto sem proprietário, com soma 9999 e com soma 10001, sucesso em criação inline na mesma transação, bloqueio de exclusão do proprietário vinculado (`409 DEPENDENCIA`) e consistência sob concorrência (`Promise.all`)
- Comandos rodados: `pnpm db:migrar`, `pnpm qualidade` → **62 testes passando**

## Decisões tomadas nesta etapa
- `fn_validar_cotas_imovel()` ignora a validação quando o registro pai em `imoveis` não existe mais, permitindo que `DELETE` na lixeira com `ON DELETE CASCADE` apague imóveis sem dependência normalmente.

## Pendências e riscos
- Nenhuma pendência bloqueante.

## Fora de escopo (não feito de propósito)
- Ciclo de vida de placas (etapa 2.4).
