# Etapa 2.6 — Importação CSV em etapas (dry-run, pendentes e desfazer)

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 2.6"`

## O que foi feito
- Criada migração `0014_importacoes.ts` com `lotes_importacao` (`uuid` PK, `sha256` único enquanto ativo com `WHERE status <> 'desfeito'`, `separador`, `colunas`, `linhas`, `mapeamento`, `erros_validacao`, `status`) e `lotes_importacao_itens` (`lote_uuid`, `entidade`, `entidade_id`, `versao_gravada`).
- Implementado parser CSV puro (`csv-parser.ts`) com remoção de BOM UTF-8, detecção automática de delimitador (`;` ou `,`), suporte a campos entre aspas com escape `""` e quebras de linha CRLF/LF.
- Ajustado limite JSON do NestJS em `app.factory.ts` para 5 MB, comportando arquivos CSV de até 4 MB (`TAMANHO_MAXIMO_CSV_BYTES` em `@pinciara/shared`).
- Implementado módulo de importação (`ImportacoesController`, `ImportacoesService`, `ImportacoesRepository`):
  - `POST /importacoes` — detecta duplicado por SHA-256 em lote ativo, parseia cabeçalho/amostra e registra auditoria.
  - `GET /importacoes/:lote` — retorna amostra, colunas, mapeamento e erros.
  - `PUT /importacoes/:lote/mapeamento` — grava de-para validando colunas existentes no CSV e reabre status para validação.
  - `POST /importacoes/:lote/validar` — dry-run completo em memória (sem gravar nas tabelas de negócio) listando erros por número da linha do CSV, validando CPF/CNPJ repetido no próprio arquivo ou já existente no banco.
  - `POST /importacoes/:lote/gravar` — grava em transação única criando registros obrigatoriamente com `pendente = true` (reutilizando `PessoasService.criarNaTransacao` e `ImoveisService.criarNaTransacao`) e registrando `versao_gravada`.
  - `POST /importacoes/:lote/desfazer` — exige `cadastros.gerenciar`; verifica alteração pós-importação (`versao`, conclusão de pendência, envio à lixeira ou dependências), recusa com `409 DEPENDENCIA` listando `itensAlterados` se houver qualquer modificação/vínculo, e caso contrário remove exclusivamente os itens gravados pelo lote.
- Corrigido `FiltroExcecoesGlobal` para serializar `detalhes` em `DominioErro` quando presentes (mantendo erros genéricos 500 totalmente opacos).

## Arquivos principais
- `apps/api/db/migrations/0014_importacoes.ts` e `apps/api/db/types.ts`
- `packages/shared/src/importacoes.schemas.ts` e `packages/shared/src/index.ts`
- `apps/api/src/cadastros/importacoes/` (`csv-parser.ts`, `importacoes.repository.ts`, `importacoes.service.ts`, `importacoes.controller.ts`)
- `apps/api/src/cadastros/` (`cadastros.manifesto.ts`, `cadastros.module.ts`, `imoveis/imoveis.service.ts`)
- `apps/api/src/app.factory.ts` e `apps/api/src/shared-kernel/filtro-excecoes.ts`
- `apps/api/test/integracao/0014_importacoes.test.ts`

## Testes
- Integração `0014_importacoes.test.ts`: dry-run sem gravar, recusa SHA-256 duplicado, gravação exclusiva como `pendente = true`, desfazer limpo preservando cadastros anteriores, e bloqueio `409 DEPENDENCIA` com listagem de item alterado.
- Comandos rodados: `pnpm db:migrar`, `pnpm qualidade` → **65 testes passando**, zero violações.

## Decisões tomadas nesta etapa
- Extraído `ImoveisService.criarNaTransacao` espelhando `PessoasService.criarNaTransacao`, evitando qualquer duplicação da lógica de validação/sequência/auditoria.
- `leads` na importação fica validado via `to_regclass('public.leads')` até a criação do módulo comercial na Fase 6.

## Pendências e riscos
- Nenhuma pendência bloqueante nova.

## Fora de escopo (não feito de propósito)
- Fila de conclusão de pendentes e busca unificada por código (etapa 2.7).
- Exportações Excel/PDF/CSV (etapa 2.8).
