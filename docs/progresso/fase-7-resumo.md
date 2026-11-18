# Resumo da Fase 7 — Operações (`M7`)

## Módulos e Migrações Entregues
- **7.1 Manutenção (`0037_manutencoes.ts`):** chamados `MA...`, teto padrão de 50000 centavos (ajustável apenas por `operacoes.gerenciar`), `manutencao_orcamentos` com índice único parcial de aprovação, bloqueio de execução acima do teto até aprovação com justificativa ≥ 3, recorrência (≥ 3 chamados da mesma categoria/imóvel em 6 meses) e conclusão transacional gerando despesa + cobrança de reembolso ao inquilino.
- **7.2 Vistoria (`0038_vistorias.ts`):** códigos `VT...`, obrigatoriedade de contrato para `entrada`/`saida`, itens por `(cômodo, item)`, emissão iniciando prazo de 5 dias corridos com bloqueio no 6º dia (`PRAZO_CONTESTACAO_ENCERRADO`) e comparador entrada × saída (`degradacoes`, `faltantes`, `sem_alteracao`, `novos`).
- **7.3 Seguros (`0039_seguros.ts`):** códigos `SE...`, validação de contrato pertencente ao mesmo imóvel, `CHECK (vigencia_fim > vigencia_inicio)`, alerta D-30 (`/seguros/a-vencer`), sinistros validados dentro da vigência e bloqueados se cancelada, renovação e cancelamento.
- **7.4 Tributos e IPTU parcelado (`0040_tributos_imovel.ts`):** `UNIQUE (imovel_id, tipo, exercicio, numero_cota)`, parcelamento via `Dinheiro.parcelar` com centavos residuais nas primeiras cotas e relatório CSV RFC 4180 (`;`, decimais com vírgula).
- **7.5 Trocas de titularidade (`0041_trocas_titularidade.ts`):** fluxo de status exclusivamente progressivo e justificativa obrigatória ≥ 3 ao indeferir.

## Qualidade e Testes
- Cobertura TDD adicionada em `0044_manutencoes.test.ts` a `0048_trocas_titularidade.test.ts` + contrato completo de rotas e permissões em `MANIFESTO_OPERACOES`.
- Última execução completa de `pnpm qualidade` após 7.5: 110 testes passando (`shared` 28 + `api` 72 em 58 arquivos + `web` 3 + `tools` 7) e `check-no-float` limpo.
