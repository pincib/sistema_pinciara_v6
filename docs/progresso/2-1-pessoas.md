# Etapa 2.1 — Pessoas com papéis múltiplos

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 2.1"`

## O que foi feito
- Criada migração `0009_pessoas.ts` com `pessoas`, `pessoa_papeis`, `pessoa_proprietario`, `pessoa_inquilino`, `pessoa_corretor`, `pessoa_fornecedor`, `pessoa_fiador`, `pessoa_prestador` e `prestador_avaliacoes`.
- Adicionada geração atômica de código automático em `shared-kernel/sequencias.ts` (`PO`, `IQ`, `PE`, `FI`, `CR`, `FO`) e trigger no Postgres tornando `codigo` imutável além da trigger `versao`.
- Implementada validação de CPF e CNPJ com dígitos verificadores e normalização de telefone com DDI 55 em `packages/shared/src/documentos.ts`.
- Criado módulo `CadastrosModule` (`MANIFESTO_CADASTROS`), `PessoasRepository`, `PessoasService` (validação de contato mínimo quando não pendente, campos personalizados, checagem de dependências, controle de versão otimista e auditoria) e `PessoasController` (`/pessoas`, `/pessoas/:id`, `/papeis`, `/avaliacoes`, `/linha-do-tempo`).
- Integrada `pessoa` à Lixeira global e Busca global via `PessoaLixeiraBuscaProvider` com CPF/CNPJ mascarado.

## Arquivos principais
- `apps/api/db/migrations/0009_pessoas.ts` e `apps/api/db/types.ts`
- `apps/api/src/shared-kernel/sequencias.ts`
- `packages/shared/src/` (`documentos.ts`, `documentos.test.ts`, `pessoas.schemas.ts`, `index.ts`)
- `apps/api/src/cadastros/` (`cadastros.manifesto.ts`, `cadastros.module.ts`, `pessoas/*`)
- `apps/api/src/app.module.ts`
- `apps/api/test/integracao/0009_pessoas.test.ts`

## Testes
- Unitários: 39 passando (`packages/shared`: 28, `apps/web`: 3, `apps/api/test/unit`: 2, `tools/`: 6+1 backup)
- Contrato de rotas: 2 passando
- Integração API: 18 passando contra `pinciara_test`
- Comandos rodados: `pnpm db:migrar`, `pnpm qualidade` → **60 testes passando**, zero violações

## Decisões tomadas nesta etapa
- Na criação de `0009`, `pessoa_inquilino.imovel_referencia_id` nasce `NOT NULL CHECK (> 0)` e receberá a FK explícita para `imoveis(id)` na migração `0010` (etapa 2.2) devido à dependência mútua entre `pessoas` e `imoveis`.
- `prestador_avaliacoes` usa FK composta `(pessoa_id, papel)` garantindo em nível de banco que somente quem possui o papel `prestador` pode ser avaliado.

## Pendências e riscos
- Nenhuma pendência bloqueante; a etapa 2.2 ligará `imovel_referencia_id` a `imoveis` e criará `imovel_proprietarios`.

## Fora de escopo (não feito de propósito)
- Edifícios, imóveis e cotas `DEFERRABLE` (etapas 2.2 e 2.3).
