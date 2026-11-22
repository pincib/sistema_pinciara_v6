# Etapa 3 — Dinheiro e Financeiro [Audit]

## Achados

### A-3.1 — Fechamento do mês implementa 3 de 5 bloqueios e fecha com avisos sem justificativa (H3)
- **Severidade:** Alto
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/financeiro/fechamentos/fechamentos.service.ts:115-162, 206-266`
- **O que está errado:** `montarSimulacao` implementa apenas 3 bloqueios (`COMPETENCIA_FUTURA`, `COBRANCA_PAGA_SEM_REPASSE`, `RAZAO_INCONSISTENTE`) contra 5 da spec (`01` §8.6.1 / `03` §5.9). Além disso, `fechar()` aceita fechar com avisos (`COBRANCAS_EM_ABERTO`, `REPASSES_NAO_TRANSFERIDOS`, `DESPESAS_EM_ABERTO`) sem exigir justificativa.
- **Cenário de falha:** Gestor fecha competência com cobranças em aberto ou pendências sem registrar justificativa obrigatória.
- **Evidência:** `fechamentos.service.ts:115-136` (3 bloqueios) e L206-232 (`if (simulacao.bloqueios.length > 0)` sem checar `justificativa` para avisos).
- **Spec:** `01_brain_system.md` §8.6.1; `03_context.md` §5.9.
- **Como corrigir (não aplicar):** Implementar os 2 bloqueios faltantes e exigir campo `justificativa` (mín. 5 caracteres) ao fechar com avisos.
- **Esforço:** M

### A-3.2 — Sem retentativa em `40001`/`40P01` e race condition (TOCTOU) em `estornarBaixa` (H9)
- **Severidade:** Alto
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/financeiro/baixas/baixas.service.ts:203-246`, `apps/api/src/financeiro/repasse/repasses.service.ts:346-400`
- **O que está errado:** (1) Busca global por `40001` e `40P01` em `apps/api/src` retornou 0 ocorrências — não há retry transacional; (2) em `estornarBaixa` (L230-246), a checagem `SELECT id FROM public.repasses WHERE cobranca_id = ... AND status = 'transferido'` é feita **sem `FOR UPDATE`**, criando TOCTOU com `transferir()` concorrente.
- **Cenário de falha:** `estornarBaixa` e `transferir` rodam em paralelo → `estornarBaixa` lê antes do commit de `transferir`, o `UPDATE repasses` afeta 0 linhas e o estorno conclui com repasse já transferido.
- **Evidência:** `baixas.service.ts:230-246` (sem `FOR UPDATE`); 0 ocorrências de `40001`/`40P01`.
- **Spec:** `01_brain_system.md` §4.3; `docs/pendencias.md` C4.
- **Como corrigir (não aplicar):** Adicionar `FOR UPDATE` na leitura de `repasses` em `estornarBaixa` (padronizando ordem de locks) e criar wrapper de retry com backoff para `40001`/`40P01`.
- **Esforço:** M

### A-3.3 — Verificação da cadeia do razão carrega toda a tabela em memória (H3)
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/financeiro/razao/razao.hash.ts:147-150`, `apps/api/src/financeiro/fechamentos/fechamentos.service.ts:130`
- **O que está errado:** `verificarCadeiaRazao` executa `selectFrom("razao").selectAll().orderBy("seq", "asc").execute()` carregando toda a tabela em RAM, e é chamado sincronamente a cada simulação/fechamento.
- **Cenário de falha:** Com crescimento do razão em produção (serverless com memória limitada), simulação/fechamento sofre OOM ou timeout.
- **Evidência:** `razao.hash.ts:147-150`, `fechamentos.service.ts:130`.
- **Spec:** `01_brain_system.md` §8.6.
- **Como corrigir (não aplicar):** Paginar por `seq` (lotes de 1000–5000 linhas) ou verificar incrementalmente a partir do último checkpoint fechado.
- **Esforço:** P

### A-3.4 — Recorrência mensal da agenda calcula mês/dia em UTC (H11)
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/produtividade/agenda/agenda.service.ts:21-52`
- **O que está errado:** `avancarDataPreservandoHorario` usa `getUTCFullYear()`, `getUTCMonth()`, `getUTCDate()`, `getUTCHours()`. Eventos após 21:00 em `America/Sao_Paulo` (UTC-3) viram o dia em UTC e podem cair no dia errado no mês seguinte.
- **Cenário de falha:** Evento em `30/01 22:00 BRT` (= `31/01 01:00 UTC`) → avanço mensal gera `28/02 01:00 UTC` = `27/02 22:00 BRT` (1 dia adiantado).
- **Evidência:** `agenda.service.ts:34-50`.
- **Spec:** `03_context.md` (fuso `America/Sao_Paulo`).
- **Como corrigir (não aplicar):** Converter para componentes locais em `America/Sao_Paulo` antes de avançar mês/dia.
- **Esforço:** P

### A-3.5 — `check-no-float.ts` tem cobertura parcial (H18)
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `tools/check-no-float.ts:12-32, 58-62`
- **O que está errado:** Não bloqueia `Number.parseFloat`, `Math.floor`, `Math.ceil`, `Math.trunc`, coerção unária `+valor`, e `dinheiro-ok:` ignora a linha inteira.
- **Cenário de falha:** Uso futuro de `Number.parseFloat` em valor monetário passa pelo gate `pnpm check:float`.
- **Evidência:** `tools/check-no-float.ts:12-32`. (Ponto positivo: 0 ocorrências de `_centavos: number` e 0 usos de `dinheiro-ok` no código atual.)
- **Spec:** `01_brain_system.md` §12.
- **Como corrigir (não aplicar):** Adicionar `Number.parseFloat` e `Math.floor|ceil|trunc` nas regras do script.
- **Esforço:** P

### A-3.6 — Status de repasse usa `cancelado` em vez de `estornado` (H12)
- **Severidade:** Baixo
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `packages/shared/src/financeiro.schemas.ts:248`, `apps/api/src/financeiro/baixas/baixas.service.ts:244`
- **O que está errado:** `STATUS_REPASSE` usa `"cancelado"` enquanto `01` §7.1 fala em `"estornado"` (e `creditos_contrato` usa `"estornado"`).
- **Cenário de falha:** Divergência terminológica entre spec, banco e relatórios.
- **Evidência:** `financeiro.schemas.ts:248`, `baixas.service.ts:244`.
- **Spec:** `01_brain_system.md` §7.1.
- **Como corrigir (não aplicar):** Atualizar `01` §7.1 para documentar `"cancelado"` (menor impacto) ou migrar o enum.
- **Esforço:** P

## Tabela de verificação das fórmulas de negócio (todas conformes)

| Regra | Código verificado | Resultado | Veredito |
|---|---|---|---|
| Encargos (2% multa + 1% juros pro rata die, 10d sobre R$ 1.000) | `encargos.ts:22-45` | Multa 20,00; juros 3,33; total 1.023,33 (`bigint`) | OK |
| Pro rata inclusivo (dia 16) | `pro-rata.ts:13-49` | `diferencaDias + 1` proporcional a `diasMes` | OK |
| `dividirPorCotas(1000, [3333,3333,3334])` | `dinheiro.ts:46-84` | Maior resto, soma exata 1000 | OK |
| `parcelar` IPTU (100 em 3 cotas) | `dinheiro.ts:89-105`, `tributos.service.ts:142-147` | 34, 33, 33 | OK |
| Reajuste (10%, 29/02, variação negativa) | `reajuste-calculo.ts:13-64`, `datas.ts:170-174` | Preserva 29/02→28/02; bloqueia deflação por padrão | OK |
| Rescisão (Lei 8.245/91 art. 4º, fim inclusivo) | `rescisao-calculo.ts:16-59` | `diferencaDias(inicio, fim) + 1` | OK |
| Repasse P1 + IRRF vigência + excedente crédito | `regra-base.ts:36-84`, `repasses.service.ts:91-124`, `irrf.service.ts:39-111`, `baixas.service.ts:143-154` | Base com multa+juros; taxa só no aluguel; excedente vira crédito fora do repasse; IRRF por vigência | OK |
| Estorno (cobrança atrasada / crédito usado) | `baixas.service.ts:249-273` | Recusa se crédito utilizado; reabre como `atrasada` se vencido | OK |

## Arquivos lidos
`tools/check-no-float.ts`, `agenda.service.ts`, `dinheiro.ts`, `datas.ts`, `financeiro.schemas.ts`, `encargos.ts`, `pro-rata.ts`, `cobrancas.service.ts`, `regra-base.ts`, `repasses.service.ts`, `baixas.service.ts`, `fechamentos.service.ts`, `irrf.service.ts`, `razao.hash.ts`, `razao.service.ts`, `regua.service.ts`, `reajuste-calculo.ts`, `rescisao-calculo.ts`, `tributos.service.ts`.
