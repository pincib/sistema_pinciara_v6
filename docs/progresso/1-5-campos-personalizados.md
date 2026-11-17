# Etapa 1.5 — Campos personalizados

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 1.5"`

## O que foi feito
- Criada migração `0007_campos_personalizados.ts` com tabela `public.campos_personalizados` (`tipo_registro`, `chave`, `rotulo`, `tipo_campo`, `opcoes jsonb`, `obrigatorio`, `ativo`), unicidade por `(tipo_registro, chave)` e CHECK garantindo lista de opções não vazia para o tipo `selecao`.
- Implementado em `packages/shared/src/campos-personalizados.ts` o construtor de validação Zod dinâmico (`construirSchemaValorCampo`, `validarValoresCamposPersonalizados`, `valorCompativelComTipoCampo`) cobrindo os 8 tipos (`texto`, `numero_inteiro`, `dinheiro`, `percentual`, `data`, `selecao`, `booleano`, `arquivo`), com `ehDataIsoValida` em `datas.ts`.
- Garantido que `dinheiro` aceita somente string inteira de centavos, `selecao` recusa valores fora de `opcoes`, e campos desativados deixam de ser obrigatórios sem apagar valores já gravados no `jsonb`.
- Implementados `CamposPersonalizadosRepository`, `CamposPersonalizadosService` (com proteção contra troca de `tipo_campo` quando já existem valores incompatíveis em tabelas criadas e auditoria transacional) e `CamposPersonalizadosController` (`GET /campos-personalizados`, `POST /campos-personalizados`, `PATCH /campos-personalizados/:id`).

## Arquivos principais
- `apps/api/db/migrations/0007_campos_personalizados.ts` e `apps/api/db/types.ts`
- `packages/shared/src/campos-personalizados.ts`, `datas.ts`, `index.ts` e `campos-personalizados.test.ts`
- `apps/api/src/nucleo/campos-personalizados/` (`campos-personalizados.repository.ts`, `campos-personalizados.service.ts`, `campos-personalizados.controller.ts`)
- `apps/api/src/nucleo/nucleo.module.ts` e `apps/api/src/app.module.ts`
- `apps/api/test/integracao/0007_campos_personalizados.test.ts`

## Testes
- Unitários: 35 passando (`packages/shared`: 24, `apps/web`: 3, `apps/api/test/unit`: 2, `tools/`: 6)
- Contrato de rotas: 2 passando
- Integração: 15 passando contra `pinciara_test` (`0001`–`0007`)
- Comandos rodados: `pnpm db:migrar`, `pnpm qualidade` → todos verdes

## Decisões tomadas nesta etapa
- As colunas `campos jsonb` das entidades de negócio (`pessoas`, `imoveis`, `contratos`, `leads`, `tabela_livre_linhas`) serão criadas nas respectivas migrações das Fases 2, 3, 6 e 8 usando diretamente `CamposPersonalizadosService.validarValores`.
- Na query string de `GET /campos-personalizados`, `apenasAtivos` aceita apenas `"true" | "false"` explícitos para evitar armadilha de coerção booleana em strings.

## Pendências e riscos
- Nenhuma pendência bloqueante; cada módulo consumidor nas Fases 2–8 deverá injetar `CamposPersonalizadosService` ao persistir `campos jsonb`.

## Fora de escopo (não feito de propósito)
- Listas do sistema e configuração de cadastros (etapa 1.6).
- Lixeira e busca global (etapa 1.7) e backup local (etapa 1.8).
