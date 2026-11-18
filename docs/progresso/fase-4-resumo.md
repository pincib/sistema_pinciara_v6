# Resumo da Fase 4 — Financeiro (`M4`)

## Escopo entregue (etapas `4.1` a `4.12`)
- **4.1 Feriados e vencimento (`0020`):** carga de feriados nacionais, RJ e de Niterói (com móveis de Páscoa) e cálculo de vencimento efetivo (dias 29–31 e prorrogação em fins de semana/feriados).
- **4.2 Cobranças mensais (`0021`):** geração idempotente em massa por competência sob concorrência (`UNIQUE (contrato_id, competencia)` + `ON CONFLICT`), pro rata com início e fim inclusivos, exclusão de cadastros pendentes e rubricas avulsas antes do pagamento.
- **4.3 Encargos (`financeiro/encargos.ts`):** função única de multa 2% + juros 1% a.m. pro rata die (base 30 dias) com arredondamento meio centavo para cima e rota somente leitura `/financeiro/encargos/simulacao`.
- **4.4 Baixa com lock (`0022`):** `SELECT ... FOR UPDATE`, `PAGAMENTO_INSUFICIENTE` abaixo do devido, excedente gravado em `creditos_contrato` (`C2`) sem entrar em repasse e escrita inicial no livro razão.
- **4.5 Estorno (`C4`):** sem exclusão física, motivo obrigatório, retorno da cobrança a `aberta`/`atrasada`, inversão no razão e bloqueio quando o repasse já foi `transferido`.
- **4.6 Razão com hash encadeado (`0023`):** triggers `BEFORE UPDATE/DELETE/TRUNCATE`, consulta paginada, verificação matemática via API/CLI `pnpm verificar:razao` e exportação.
- **4.7 Repasse (`0025`):** trigger no banco exigindo cobrança `paga`, índice único parcial ativo `(cobranca_id, proprietario_pessoa_id)`, regra `P1`/`P12` em `repasse/regra-base.ts`, rateio ao centavo por maior resto, fluxo `previsto -> autorizado -> transferido` e previsão em 5 dias úteis.
- **4.8 IRRF por vigência (`0024`):** carga da vigência `2024-02-01` importada da v5 marcada como a validar com contador (`P2`), erro explícito `IRRF_SEM_VIGENCIA`, isenção PJ e inserção de novas vigências apenas por gestor sem alterar históricos.
- **4.9 Despesas (`0026`):** vínculo obrigatório com imóvel, `favorecido_id` opcional para fornecedor, alerta não bloqueante de duplicidade (`aviso: "possivel_duplicada"`), recobrança automática na cobrança da competência, pagamento no razão (`despesa_imovel`), cancelamento e recorrência preservando o dia.
- **4.10 Inadimplência e régua simulada (`0027`):** aging em 6 faixas (`1-5`, `6-15`, `16-30`, `31-60`, `61-120`, `121+`) e régua `D-5`/`D0`/`D+3`/`D+10` com `CHECK (enviado_realmente = false)` e zero envio externo.
- **4.11 Fechamento de mês (`0028`):** travas `MES_FECHADO` (HTTP `423`) em `cobrancas`, `cobranca_itens`, `baixas`, `repasses`, `despesas`, `razao` e `anexos` vinculados a `despesa` (`C6`), bloqueio de competência futura ou baixa sem repasse, e reabertura exclusiva de gestor com lançamento `ajuste`.
- **4.12 Grade mensal (`0029`):** grade anual derivada estritamente das cobranças com marcação manual (`PROP`, `NT`, `DAP`) apenas onde não há cobrança.

## Gate M4
- Todas as migrações até `0029_grade_marcas` aplicadas e testadas.
- `pnpm qualidade` verde com **88 testes** passando, zero erros de lint, tipagem estrita e zero violações em `check-no-float.ts`.
