# Etapa 2.8 — Exportações (Excel, PDF e CSV)

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 2.8"`

## O que foi feito
- Implementado endpoint `GET /api/v1/exportacoes/:listagem?formato=xlsx|pdf|csv` em `NucleoModule` (`ExportacoesController`, `ExportacoesService`, `formatadores-exportacao.ts`) suportando as 7 listagens do PRD (`imoveis`, `pessoas`, `contratos`, `leads`, `cobrancas`, `repasses`, `razao`).
- Implementados geradores dedicados sem ponto flutuante:
  - **XLSX** (`exceljs`): cabeçalho em negrito, largura ajustada, valores monetários em `R$`, neutralização contra fórmula em células de texto.
  - **PDF** (`pdfkit`): cabeçalho tabular e paginação A4 paisagem começando em `%PDF-`, com valores monetários formatados via `formatarReais(bigint)` (`R$ 1.500,50`).
  - **CSV** (RFC 4180 com `;`): valores monetários em `bigint` convertidos para decimal com vírgula (`1500,50`, sem `R$`), escaping RFC 4180 e neutralização contra formula-injection (`=`, `+`, `-`, `@`, `\t`, `\r`).
- Registrado `CadastrosExportacaoProvider` em `CadastrosModule` fornecendo exportação de `pessoas` (CPF/CNPJ mascarado) e `imoveis`, mantendo provedor extensível para contratos, leads, cobranças, repasses e razão.
- Aplicada checagem estrita de permissão por listagem (`cadastros.ler`, `contratos.ler`, `comercial.ler`, `financeiro.ler` -> `403 SEM_PERMISSAO` se negada) e registro obrigatório de auditoria com ação `exportar`.

## Arquivos principais
- `packages/shared/src/exportacoes.schemas.ts` e `packages/shared/src/index.ts`
- `apps/api/src/nucleo/exportacoes/` (`formatadores-exportacao.ts`, `exportacoes.service.ts`, `exportacoes.controller.ts`)
- `apps/api/src/nucleo/nucleo.module.ts` e `apps/api/src/app.module.ts`
- `apps/api/src/cadastros/exportacao/cadastros-exportacao.provider.ts` e `apps/api/src/cadastros/cadastros.module.ts`
- `apps/api/test/integracao/0016_exportacoes.test.ts`

## Testes
- Integração `0016_exportacoes.test.ts`: validação XLSX legível com CPF mascarado, PDF `%PDF-` com valor formatado `R$ 1.500,50`, CSV com separador `;`, neutralização de formula-injection e valor decimal com vírgula `1500,50`, bloqueio `403 SEM_PERMISSAO` e trilha de auditoria `exportar`.
- Comandos rodados: `pnpm qualidade` → **67 testes passando**, zero violações.

## Decisões tomadas nesta etapa
- `ExportacoesService` usa arquitetura extensível de provedores (`registrarProvedor`), espelhando `BuscaService` e `LixeiraService`, e mantém definições padrão por listagem para validar permissões e cabeçalhos mesmo antes dos módulos das fases 3–6 serem criados.

## Pendências e riscos
- Nenhuma pendência bloqueante.

## Fora de escopo (não feito de propósito)
- Contratos e garantias (Fase 3).
