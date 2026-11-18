# Resumo da Fase 5 — Arquivos e integrações desligadas (`M5`)

## Escopo entregue (etapas `5.1` a `5.3`; etapa `5.4` adiada por `C1`)
- **5.1 Parsers CNAB 240/400 e OFX (`0030`):** parsers puros sem ponto flutuante, fixtures sintéticas em `apps/api/test/fixtures/`, detecção de liquidação (`06`/`15`/`17` em CNAB e `CREDIT` positivo em OFX) e upload idempotente por SHA-256 em `POST /api/v1/conciliacao/arquivos`.
- **5.2 Conciliação (`0031`):** classificação persistida em `conciliacao_itens` (`liquidado`, `duplicado`, `nao_localizado`, `divergente`, `ignorado`, `resolvido`), baixa automática reutilizando `BaixasService`, proteção estrita contra lançamentos em mês fechado (vira `divergente`) e resolução manual com justificativa sem movimentação financeira.
- **5.3 Integrações desligadas:** interfaces desacopladas e adaptadores `Desligado` para Boleto/Pix, NFS-e, WhatsApp API, Assinatura e Portais, com listagem e teste retornando `503 DESLIGADO` apenas para gestor e zero conexão externa.
- **5.4 DIMOB e RPS:** adiada fora do escopo da v6 conforme decisão `C1`.

## Gate M5
- Migrações `0030` e `0031` aplicadas e validadas.
- `pnpm qualidade` verde com **94 testes** passando, zero lint/typecheck e zero violações em `check-no-float.ts`.
