# Resumo da Fase 3 — Contratos e garantias

**Status:** Concluída (`3.1` a `3.5`) · **Data:** 2026-11-17

## Entregas consolidadas
1. **Contrato e partes (`3.1`, `907ad20`, `0015_contratos`)**: tabela `contratos` (`CT` imutável, status `pendente → ativo → em_renovacao → encerrado / rescindido`, `CHECK (fim >= inicio)`, dia `1..31`, aluguel `bigint` centavos) e `contrato_inquilinos` com trigger `DEFERRABLE` + advisory lock exigindo soma exatamente `10000` pb para ativação/vigência, exclusão de imóveis/pessoas pendentes, sincronização de `imoveis.locado` e integração com lixeira, busca global, busca por código e exportação CSV/XLSX/PDF.
2. **Garantias (`3.2`, `8fc694a`, `0016_garantias`)**: suporte a `fiador`, `caucao`, `seguro_fianca`, `titulo_capitalizacao` e `sem_garantia` (sempre nascendo `pendente`), validação de papel `fiador`, bloqueio `409 DEPENDENCIA` na exclusão de fiador vinculado, fila `/garantias/pendencias` e aviso `regra a definir` em caução conforme pendência `P11`.
3. **Índices e reajuste (`3.3`, `db1bb56`, `0017_indices_reajustes`)**: índices `IGP-M`, `IPCA`, `IVAR` e `INPC`, cálculo `bigint` com arredondamento meio-centavo para cima (`10%` sobre `R$ 1.000,00` = `R$ 1.100,00`), proteção padrão contra deflação, data-base `29/02 → 28/02` e projeção `GET /contratos/a-reajustar?horizonte=60`.
4. **Linha do tempo, aditivos e rescisão (`3.4`, `491a117`, `0018_contrato_eventos`)**: tabela `contrato_eventos` append-only bloqueada contra `UPDATE`, `DELETE` e `TRUNCATE`, aditivos versionados, simulação read-only e rescisão efetiva com cálculo proporcional da Lei 8.245/91 art. 4º (`multa integral × dias que faltam ÷ dias do contrato`, fim inclusivo) validada manualmente no dia 1 e no último dia.
5. **PDFs de contrato e carta de reajuste (`3.5`, `0019_modelos_contrato`)**: modelos editáveis com versionamento não destrutivo (`PUT /modelos-contrato/:id` e `restaurar_original`), renderização com lacuna visual (`____________`) para campos vazios e geração via `pdfkit` (`modelo.pdf` e `carta.pdf`).

## Verificação do portão M3 (`pnpm qualidade`)
- `biome check .`: 0 erros, 0 avisos
- `tsc --noEmit`: verde em `shared`, `api`, `web` e `tools`
- Testes: **72 passando** (`shared`: 28, `web`: 3, `api`: 34, `tools`: 7)
- `pnpm check:float`: zero violações
- Pendência conhecida não bloqueante: **P11** (caução exibindo `"regra a definir"`, sem cálculo automático).
