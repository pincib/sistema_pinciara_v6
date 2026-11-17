# Resumo da Fase 2 — Cadastros, placas, anexos e importação

**Status:** Concluída (`2.1` a `2.8`) · **Data:** 2026-11-17

## Entregas consolidadas
1. **Pessoas com múltiplos papéis (`2.1`, `e1a9d7f`, `0009_pessoas`)**: 6 papéis (`proprietario`, `inquilino`, `corretor`, `fornecedor`, `fiador`, `prestador`), tabelas satélites por papel, avaliações para `prestador`, geração automática de código imutável (`PO`/`IQ`/`PE`/`FI`/`CR`/`FO`), validação completa de CPF/CNPJ e normalização de telefone DDI `55`.
2. **Edifícios e imóveis (`2.2`, `2f3d5e6`, `0010_edificios_imoveis`)**: tipos de imóvel com prefixos próprios (`LO`/`AC`/`TE`/`CA`/`AP`/`FL`/`CO`/`GA`/`SA`/`CH`/`PR`/`IL`), código imutável por sequência com preservação do código anterior em `imoveis_codigos_historico` e busca por ambos os códigos, ficha omitindo `0` vagas e FK real de `pessoa_inquilino.imovel_referencia_id`.
3. **Cotas de proprietários (`2.3`, `f9c3d7b`, `0011_imovel_proprietarios`)**: tabela `imovel_proprietarios` com trigger `CONSTRAINT DEFERRABLE INITIALLY DEFERRED` e advisory lock garantindo soma exatamente igual a `10000` pontos-base (100%), mais criação inline transacional de proprietário no cadastro de imóvel.
4. **Placas (`2.4`, `bb4ab04`, `0012_placas`)**: ciclo de vida com CHECKs de integridade (`estado = 'utilizada' <=> imovel_id IS NOT NULL`, validade de datas), trava otimista `409 CONFLITO_VERSAO`, histórico `placa_movimentos` append-only protegido por trigger, mínimos de estoque e geração automática de faltantes.
5. **Anexos (`2.5`, `e5e174a`, `0013_anexos`)**: porta `ArmazenamentoAnexos` (`MemoriaArmazenamento` + `DriveArmazenamentoDesligado` `503 DESLIGADO` para pendências P3/P4), conferência real de magic bytes, SHA-256 no servidor, limite de 10 MB, sanitização de `Content-Disposition`, voter anti-IDOR por módulo e auditoria `download_anexo`.
6. **Importação CSV em etapas (`2.6`, `99273ca`, `0014_importacoes`)**: parser CSV auto-detect (`;`/`,`), limite de 4 MB, detecção de duplicado por SHA-256 em lote ativo, mapeamento de colunas, dry-run com erros por linha sem escrita, gravação transacional exclusivamente como `pendente = true` e `desfazer` com bloqueio `409 DEPENDENCIA` se algum item foi alterado depois.
7. **Pendentes e código por busca (`2.7`, `fdcadfb`, `0015_pendentes_codigos`)**: fila `GET /cadastros/pendentes`, conclusão validada (`POST /pessoas/:id/concluir` e `POST /imoveis/:id/concluir`), filtros operacionais excluindo pendentes de rodízio e indicadores, selo `pendente` na busca global e busca exata `GET /cadastros/codigos/:codigo` extensível a pessoa, edifício, imóvel (atual/histórico), placa, contrato e lead.
8. **Exportações (`2.8`, `0016_exportacoes.test.ts`)**: `GET /exportacoes/:listagem?formato=xlsx|pdf|csv` usando `exceljs` e `pdfkit`, separador `;` + vírgula decimal + proteção contra formula-injection no CSV, valores monetários formatados em `R$` no PDF, CPF mascarado, permissão específica da listagem (`403`) e auditoria `exportar`.

## Verificação do portão M2 (`pnpm qualidade`)
- `biome check .`: 0 erros, 0 avisos
- `tsc --noEmit`: verde em `shared`, `api`, `web` e `tools`
- Testes: **67 passando** (`shared`: 28, `web`: 3, `api`: 29, `tools`: 7)
- `pnpm check:float`: zero violações
- Pendência conhecida não bloqueante: **P3 / P4** (credenciais/driver real do Google Drive mantidos atrás da porta `ArmazenamentoAnexos` conforme gate aprovado).
