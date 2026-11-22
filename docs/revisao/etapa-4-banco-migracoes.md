# Etapa 4 — Banco e Migrações [Audit]

**Resumo:** 48 migrações (`0001_base.ts` a `0048_ajuda.ts`), todas com `up()` e `down()`, ordenadas lexicograficamente em `migrador.ts`. `apps/api/db/types.ts` contém **88 tabelas**, batendo 1:1 com as 88 tabelas criadas nas migrações. `0001_base.ts` revoga privilégios de `anon` e `authenticated` no schema `public` e não há nenhuma função `SECURITY DEFINER`.

## Achados

### A-4.1 — `pg.Pool` com `options: "-c search_path=public"` e sem `max`/`ssl` para Supabase pooler (H10)
- **Severidade:** Alto
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/shared-kernel/banco.ts:24-34`
- **O que está errado:** Além de não definir `max` nem `ssl` (ver A-8.5), passa startup parameter `options: "-c search_path=public"`, que o Supavisor em modo transaction pooling (porta 6543) frequentemente rejeita ou ignora.
- **Cenário de falha:** Conexão ao Supabase pela porta 6543 falha no handshake com erro de startup parameter não suportado.
- **Evidência:** `banco.ts:26-29`. (Ponto positivo: `pg_advisory_xact_lock` é usado apenas dentro de transações, compatível com transaction pooling, e não há `SET` fora de transação.)
- **Spec:** `01_brain_system.md` §14.
- **Como corrigir (não aplicar):** Remover `options: "-c search_path=public"` em modo pooler (todas as queries/funções já usam schema `public`) e configurar `max`/`ssl`/timeouts via env.
- **Esforço:** P

### A-4.2 — `kanban_cards` sem coluna `contrato_id` (H4)
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/db/migrations/0042_kanban.ts:33-53`
- **O que está errado:** Possui `imovel_id` e `lead_id`, mas não possui `contrato_id` (consolidado com A-1.2).
- **Cenário de falha:** Impossível vincular card Kanban a contrato no banco.
- **Evidência:** `0042_kanban.ts:44-45`.
- **Spec:** `03_context.md` §1.3; `docs/pendencias.md` C1.
- **Como corrigir (não aplicar):** Nova migração `0049_*` adicionando `contrato_id`.
- **Esforço:** P

### A-4.3 — Regex permissiva em `razao.competencia`
- **Severidade:** Baixo
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/db/migrations/0022_baixas_credito_razao.ts:60`
- **O que está errado:** `CHECK (competencia ~ '^[0-9]{4}-[0-9]{2}$')` aceita meses inválidos (`2026-00`, `2026-99`), divergindo do padrão `^[0-9]{4}-(0[1-9]|1[0-2])$` usado nas demais tabelas.
- **Cenário de falha:** Inserção SQL direta com mês `00` ou `99` passa pelo constraint.
- **Evidência:** `0022_baixas_credito_razao.ts:60`.
- **Spec:** `01_brain_system.md` §8.
- **Como corrigir (não aplicar):** Nova migração substituindo o `CHECK` por `^[0-9]{4}-(0[1-9]|1[0-2])$`.
- **Esforço:** P

### A-4.4 — Funções PL/pgSQL sem `SET search_path = public` explícito
- **Severidade:** Baixo
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `0001_base.ts:15-36`, `0011`, `0012`, `0015`, `0018`, `0025`, `0028`, `0032`, `0033`
- **O que está errado:** Funções de trigger são `SECURITY INVOKER` e qualificam tabelas com `public.`, mas não fixam `SET search_path = public` na assinatura (alerta comum do Supabase Database Linter).
- **Cenário de falha:** Aviso de segurança no linter do Supabase.
- **Evidência:** Definições `CREATE OR REPLACE FUNCTION` nas migrações citadas.
- **Spec:** Boas práticas PostgreSQL/Supabase.
- **Como corrigir (não aplicar):** Adicionar `SET search_path = public` em nova migração se necessário para limpar alertas do Supabase.
- **Esforço:** P

### A-4.5 — FKs sem índice dedicado e `pg_trgm` restrito a `pessoas`
- **Severidade:** Baixo
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `0025_repasses.ts:8-9`, `0032_leads.ts:71`, `0042_kanban.ts:35,39,44,45`, `0009_pessoas.ts`
- **O que está errado:** FKs como `repasses(baixa_id, proprietario_pessoa_id)`, `lead_imoveis(imovel_id)` e `kanban_cards(quadro_id, responsavel_id, imovel_id, lead_id)` não têm índice dedicado; `gin_trgm_ops` existe apenas em `pessoas`.
- **Cenário de falha:** Seq scans em joins/deletes com crescimento de volume.
- **Evidência:** Migrações citadas.
- **Spec:** `01_brain_system.md` §8.
- **Como corrigir (não aplicar):** Criar índices em migração futura conforme crescimento da base.
- **Esforço:** P

## Tabela Invariante (`01` §8) × Onde é garantida

| Invariante | Status | Onde é garantida |
|---|---|---|
| `auditoria`, `razao`, `placa_movimentos`, `contrato_eventos`, `lead_historico_etapas` append-only | OK | `0006`, `0023`, `0012`, `0018`, `0033` (`BEFORE UPDATE/DELETE/TRUNCATE`) |
| Trava de mês fechado (incl. `anexos` C6) | OK | `0028_fechamentos_mes.ts:92-132` |
| Cotas `imovel_proprietarios` `DEFERRABLE` (10000 pb) | OK | `0011_imovel_proprietarios.ts:64-76` |
| `contrato_inquilinos` `DEFERRABLE` | OK | `0015_contratos.ts:154-166` |
| `CHECK` placa `utilizada` ↔ `imovel_id IS NOT NULL` | OK | `0012_placas.ts:27` |
| Lead completo com imóvel `DEFERRABLE` | OK | `0032_leads.ts:128-140` |
| Repasse só com cobrança `paga` | OK | `0025_repasses.ts:47-68` |
| `regua_notificacoes.enviado_realmente = false` | OK | `0027_regua_notificacoes.ts:9-10` |
| Regex `competencia` | Parcial | `0022_baixas_credito_razao.ts:60` (A-4.3) |
| Enums por `CHECK` (sem `CREATE TYPE`) | OK | Todas as 48 migrações |
| Valores não negativos | OK | `CHECK (>= 0)` / `(> 0)` |
| `kanban_cards.contrato_id` (H4) | Ausente | `0042_kanban.ts:33-53` (A-4.2) |

## Arquivos lidos
`banco.ts`, `migrador.ts`, `cli.ts`, `seeds/feriados.ts`, `seeds/irrf.ts`, `db/types.ts`, e varredura completa das 48 migrações em `apps/api/db/migrations/`.
