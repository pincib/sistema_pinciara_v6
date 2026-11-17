# Etapa 3.5 — PDFs de modelo de contrato editável e carta de reajuste

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 3.5"`

## O que foi feito
- Criada migração `0019_modelos_contrato.ts` com tabelas `public.modelos_contrato` e `public.modelos_contrato_versoes` (`UNIQUE (modelo_id, versao)`), incluindo seed inicial do modelo padrão editável.
- Implementado renderizador seguro `renderizarTextoModelo` (`renderizador-modelo.ts`) com geração de PDF via `pdfkit`:
  - Todo placeholder `{{campo}}` sem valor preenchido no contrato/partes é renderizado como lacuna visual (`____________`), nunca como `{{campo}}`.
- Implementados `ModelosDocumentosRepository`, `ModelosDocumentosService` e `ModelosContratoController` além dos endpoints de PDF no `ContratosController` e declarações em `contratos.manifesto.ts`:
  - `GET /api/v1/modelos-contrato` — lista modelos com texto atual e histórico completo de versões.
  - `PUT /api/v1/modelos-contrato/:id` — cria nova versão incremental (`versao_atual + 1`) preservando integralmente as versões anteriores e suportando `restaurar_original`.
  - `GET /api/v1/contratos/:id/documentos/modelo.pdf` — gera PDF (`%PDF-`) com dados mascarados/formatados e lacunas nos campos vazios.
  - `GET /api/v1/contratos/:id/reajustes/:reajusteId/carta.pdf` — gera carta de reajuste em PDF (`%PDF-`) com índice, variação, aluguel anterior e novo valor formatados em `R$`.

## Arquivos principais
- `packages/shared/src/contratos.schemas.ts`
- `apps/api/db/migrations/0019_modelos_contrato.ts` e `apps/api/db/types.ts`
- `apps/api/src/contratos/documentos/` (`renderizador-modelo.ts`, `modelos-documentos.repository.ts`, `modelos-documentos.service.ts`, `modelos-contrato.controller.ts`)
- `apps/api/src/contratos/` (`contratos.controller.ts`, `contratos.manifesto.ts`, `contratos.module.ts`)
- `apps/api/test/integracao/0021_pdfs_modelos_contrato.test.ts`

## Testes
- Integração `0021_pdfs_modelos_contrato.test.ts`: listagem de modelo padrão v1, criação de v2 preservando v1, restauração do original criando v3, `modelo.pdf` iniciando com `%PDF-` e exibindo `____________` em campo não preenchido (sem `{{...}}`), e `carta.pdf` com valores formatados em `R$`.
- Comandos rodados: `pnpm db:migrar`, `pnpm qualidade` → **72 testes passando**, zero violações.

## Decisões tomadas nesta etapa
- Numeração de migrações mantida estritamente sequencial em 4 dígitos (`0019_modelos_contrato.ts`) por exigência do `REGEX_MIGRACAO` do migrador Kysely; as migrações da Fase 4 seguirão sequencialmente a partir de `0020`.

## Pendências e riscos
- Nenhuma pendência bloqueante.

## Fora de escopo (não feito de propósito)
- Módulo financeiro (Fase 4).
