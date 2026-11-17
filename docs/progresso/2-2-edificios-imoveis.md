# Etapa 2.2 — Edifícios e imóveis

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 2.2"`

## O que foi feito
- Criada migração `0010_edificios_imoveis.ts` com `edificios`, `imoveis`, `imovel_detalhes`, `imovel_pisos` e `imoveis_codigos_historico`, além da ligação da FK `pessoa_inquilino.imovel_referencia_id -> imoveis(id)`.
- Implementados schemas Zod em `packages/shared/src/imoveis.schemas.ts` para os 12 tipos de imóvel, normalização de CEP (8 dígitos) e UF (2 letras maiúsculas), detalhes estruturais e validações obrigatórias do PRD §6 (`logradouro`, `numero`, `cidade`, `estado`, `cep`, `pretensao`, `finalidade`, `local_chaves`).
- Implementados CRUDs versionados e auditados para `edificios` e `imoveis`, gerando códigos automáticos por tipo (`ED`, `AP`, `CO`, `CA`, etc.).
- Garantida troca de tipo de imóvel gerando novo código e preservando o código anterior em `imoveis_codigos_historico` (achável pela busca global e pelo filtro `GET /imoveis?q=`).
- Garantido que `vagas_cobertas = 0` e `vagas_descobertas = 0` são gravadas em `imovel_detalhes` e ocultadas na resposta da ficha `GET /imoveis/:id`.
- Corrigido `PessoasRepository.gravarDadosPapel` para usar `doNothing()` quando não há campos opcionais no `upsert` do subpapel.

## Arquivos principais
- `apps/api/db/migrations/0010_edificios_imoveis.ts` e `apps/api/db/types.ts`
- `packages/shared/src/imoveis.schemas.ts` e `index.ts`
- `apps/api/src/cadastros/` (`edificios/*`, `imoveis/*`, `cadastros.manifesto.ts`, `cadastros.module.ts`, `pessoas/pessoas.repository.ts`)
- `apps/api/test/integracao/0010_edificios_imoveis.test.ts` e `0009_pessoas.test.ts`

## Testes
- Unitários: 39 passando
- Contrato de rotas: 2 passando
- Integração API: 19 passando contra `pinciara_test`
- Comandos rodados: `pnpm db:desfazer-ultima`, `pnpm db:migrar`, `pnpm qualidade` → **61 testes passando**

## Decisões tomadas nesta etapa
- Expressão regular do CEP no CHECK SQL escrita com `[0-9]{8}` em vez de `\d{8}` para evitar interpretação de escape em template literal JavaScript.
- `GET /imoveis/:id` omite `vagas_cobertas`/`vagas_descobertas` quando iguais a 0 na ficha (com opção `?incluirZeros=true` caso formulários precisem ler explicitamente).

## Pendências e riscos
- A tabela `imovel_proprietarios` e as triggers `DEFERRABLE` de cota = 10000 serão aplicadas na etapa 2.3 (`0011`).

## Fora de escopo (não feito de propósito)
- Cotas `DEFERRABLE INITIALLY DEFERRED` e `PUT /imoveis/:id/proprietarios` (etapa 2.3).
