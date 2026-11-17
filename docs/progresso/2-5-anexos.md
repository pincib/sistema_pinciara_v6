# Etapa 2.5 — Anexos (interface Drive + armazenamento em memória)

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 2.5"`

## O que foi feito
- Criada migração `0013_anexos.ts` com tabela `public.anexos` (`entidade_tipo`, `entidade_id`, `categoria`, `nome_original`, `mime`, `tamanho_bytes` até 10 MB, `sha256`, `drive_file_id`, `status`) e ligação da FK opcional `placas.foto_anexo_id -> anexos(id)`.
- Definida a porta `ArmazenamentoAnexos` (`armazenamento.port.ts`) com `MemoriaArmazenamento` (para execução local e testes sem rede) e `DriveArmazenamentoDesligado` (retornando `503 DESLIGADO` citando pendências P3 e P4 caso `ANEXOS_DRIVER=drive` sem configuração).
- Implementada verificação real por magic bytes + extensão em `magic-bytes.ts` (PDF, JPEG, PNG, DOCX, XLSX), cálculo de SHA-256 no servidor e sanitização estrita de nome de arquivo em `Content-Disposition`.
- Implementado `AnexosVoterService` verificando módulo ativo e permissão do perfil na entidade dona (prevenção de IDOR em metadados, confirmação, download e exclusão).
- Implementados endpoints `GET /anexos`, `POST /anexos/sessoes`, `POST /anexos/:id/confirmar`, `GET /anexos/:id`, `GET /anexos/:id/download` (streaming com `X-Content-Type-Options: nosniff`, `Cache-Control: no-store` e auditoria `download_anexo`) e `DELETE /anexos/:id` + provedor de lixeira.

## Arquivos principais
- `apps/api/db/migrations/0013_anexos.ts` e `apps/api/db/types.ts`
- `packages/shared/src/anexos.schemas.ts` e `index.ts`
- `apps/api/src/anexos/` (`anexos.manifesto.ts`, `anexos.module.ts`, `armazenamento.port.ts`, `magic-bytes.ts`, `anexos.voter.ts`, `anexos.repository.ts`, `anexos.service.ts`, `anexos.controller.ts`, `anexos-lixeira.provider.ts`)
- `apps/api/src/app.module.ts`
- `apps/api/test/integracao/0013_anexos.test.ts`

## Testes
- Unitários: 39 passando
- Contrato de rotas: 2 passando
- Integração API: 22 passando contra `pinciara_test` (rodando 100% em memória sem rede)
- Comandos rodados: `pnpm db:migrar`, `pnpm qualidade` → **64 testes passando**, zero violações

## Decisões tomadas nesta etapa
- Conforme gate antes de 2.5 (`02_roadmap.md` e `docs/pendencias.md` P3/P4), foi implementada a interface `ArmazenamentoAnexos`, `MemoriaArmazenamento` e `DriveArmazenamentoDesligado` (503 `DESLIGADO`), deixando a implementação HTTP real da Google Drive API para quando as credenciais P3/P4 forem fornecidas em produção.

## Pendências e riscos
- **P3 / P4:** Configurar driver real do Google Drive (`service account` vs OAuth + `uploadUrl` resumable) quando credenciais de produção estiverem disponíveis.

## Fora de escopo (não feito de propósito)
- Chamadas HTTP reais para Google Drive API (bloqueado por P3/P4).
- Importação CSV em etapas (etapa 2.6).
