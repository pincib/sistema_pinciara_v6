# Relatório de Code Review e Code Audit — Plataforma Pinciara v6

**Data:** 2026-11-22 | **Escopo:** `apps/api`, `apps/web`, `packages/shared`, `tools`, `e2e`, configs | **Modo:** Somente leitura (nenhum código alterado)

---

## 1. Veredito

**NÃO PRONTO PARA PRODUÇÃO (NO-GO).**
A base é sólida em tipagem, testes (160 unitários/integração + 20 E2E verdes) e precisão financeira (`bigint`), mas **3 bloqueadores críticos** quebram a aplicação imediatamente após o deploy na Vercel: (1) CSP `style-src 'self'` em `vercel.json:28` bloqueia 472 estilos inline do frontend + Tiptap/Recharts; (2) Vercel Cron em `vercel.json:18` chama `GET /api/v1/jobs/executar-diario`, rota inexistente (`404`); (3) anexos usam `MemoriaArmazenamento` por padrão em produção (`anexos.module.ts:20-25`), perdendo arquivos a cada cold start. Somam-se 2 riscos altos de infraestrutura (`trust proxy` ausente; `pg.Pool` sem `max`/`ssl` e com `options` incompatível com Supavisor) e 3 riscos altos de segurança/negócio (IDOR em anexos de lead, `LeadPolicy` por e-mail/fail-open, `falha_login` com lock global na auditoria).

---

## 2. Os 10 achados mais graves

1. **A-8.3 [Crítico]** CSP `style-src 'self'` bloqueia 472 `style={{...}}` + Tiptap/Recharts (`vercel.json:28`, `NotasTab.tsx:52-59`).
2. **A-8.1 / A-1.1 [Crítico]** Vercel Cron chama `GET /api/v1/jobs/executar-diario` (inexistente); só 2 de 7 jobs existem (`vercel.json:18`, `jobs.controller.ts:16-26`).
3. **A-8.2 [Crítico]** Anexos fazem fallback silencioso para `MemoriaArmazenamento` em produção; driver Drive está desligado (`anexos.module.ts:18-26`, `armazenamento.port.ts:59-78`).
4. **A-2.1 [Alto]** IDOR / bug de namespace em `AnexosVoterService`: compara `leads.corretor_id` (`pessoas.id`) com `usuarios.id` (`anexos.voter.ts:86-97`).
5. **A-2.2 [Alto]** `LeadPolicy` vincula corretor por e-mail quando `usuario_id IS NULL` e tem caminhos fail-open (`lead.policy.ts:32-34,58-70,81-83`).
6. **A-2.3 [Alto]** `falha_login` em rota pública adquire `pg_advisory_xact_lock` global na tabela `auditoria`; agravado por P9 sem rate limit (`auth.service.ts:68-79`, `auditoria.hash.ts:93`).
7. **A-8.5 / A-4.1 [Alto]** `pg.Pool` sem `max`/`ssl`/timeouts e com `options: "-c search_path=public"` incompatível com Supavisor porta 6543 (`banco.ts:24-34`).
8. **A-8.4 [Alto]** Express sem `trust proxy` atrás da Vercel corrompe `req.ip` na auditoria e `req.protocol` (`app.factory.ts:16-20`).
9. **A-3.2 [Alto]** Sem retentativa em `40001`/`40P01` e race condition (TOCTOU) sem `FOR UPDATE` em `repasses` durante `estornarBaixa` (`baixas.service.ts:230-246`).
10. **A-3.1 [Alto]** Fechamento do mês implementa 3 de 5 bloqueios da spec e fecha com avisos sem exigir justificativa (`fechamentos.service.ts:115-162,206-266`).

---

## 3. Tabela completa de achados (deduplicada)

| Id | Sev. | Lente | Onde | Resumo | Esforço |
|---|---|---|---|---|---|
| A-8.3 / A-7.1 | Crítico | Audit | `vercel.json:28`, `NotasTab.tsx:52-59` | CSP `style-src 'self'` quebra 472 estilos inline + Tiptap/Recharts (H6) | P |
| A-8.1 / A-1.1 | Crítico | Audit | `vercel.json:18`, `jobs.controller.ts:16-26` | Cron aponta para rota inexistente + verbo GET; faltam 5 de 7 jobs (H1) | M |
| A-8.2 | Crítico | Audit | `anexos.module.ts:18-26`, `armazenamento.port.ts:59-78` | Fallback silencioso para `MemoriaArmazenamento`; Drive desligado (H2) | P / G |
| A-2.1 | Alto | Audit | `anexos.voter.ts:86-97` | IDOR em anexos de lead (`corretor_id` vs `usuarioId`) | P |
| A-2.2 | Alto | Audit | `lead.policy.ts:32-34,58-70,81-83` | Vínculo por e-mail e fail-open em `LeadPolicy` (H7) | P |
| A-2.3 | Alto | Audit | `auth.service.ts:68-79`, `auditoria.hash.ts:93` | `falha_login` serializa `auditoria` com advisory lock global (H15+P9) | P |
| A-8.5 / A-4.1 | Alto | Audit | `banco.ts:24-34` | `pg.Pool` sem `max`/`ssl`/timeouts e com `options` incompatível com pooler (H10) | P |
| A-8.4 | Alto | Audit | `app.factory.ts:16-20` | Express sem `trust proxy` na Vercel (H5) | P |
| A-3.2 | Alto | Audit | `baixas.service.ts:230-246` | Sem retry `40001`/`40P01` + TOCTOU sem `FOR UPDATE` em `estornarBaixa` (H9) | M |
| A-3.1 | Alto | Audit | `fechamentos.service.ts:115-162,206-266` | Fechamento com 3/5 bloqueios e fecha com avisos sem justificativa (H3) | M |
| A-5.1 | Alto | Review | `modulos.registry.ts:162-245` | Ativar/desativar módulo sem transação e sem auditoria (H8) | P |
| A-5.2 | Alto | Review | `kanban.service.ts:141-160` | `removerQuadro` faz hard delete sem lixeira e auditoria sem `antes` (H13) | M |
| A-7.2 | Alto | Review | `cliente.ts:74-101` | Cliente HTTP sem tratamento global de `401` e `JSON.parse` sem `try/catch` | P |
| A-1.2 / A-4.2 | Médio | Audit | `0042_kanban.ts:44-45` | `kanban_cards` sem `contrato_id` (viola `03` §1.3 e C1 / H4) | P |
| A-1.3 | Médio | Audit | `repasses.controller.ts:39,53`, `comercial.controller.ts:58-60`, `usuarios.controller.ts:40` | Divergências de permissão contra `01` §11 | P |
| A-2.4 | Médio | Audit | `tabelas-livres.service.ts:119-179`, `kanban.service.ts:95-160` | Sem checagem de autoria (`criado_por`) em escrita/exclusão | P |
| A-2.5 | Médio | Audit | `exportacoes.service.ts:202-218`, `anexos.service.ts:204-216` | `GET` grava na auditoria com lock global | P |
| A-2.6 | Médio | Audit | `cadastros-exportacao.provider.ts:51-58` e repositórios | `LIKE` sem escape de `%` e `_` | P |
| A-3.3 | Médio | Audit | `razao.hash.ts:147-150` | `verificarCadeiaRazao` carrega toda a tabela em RAM (H3) | P |
| A-3.4 | Médio | Audit | `agenda.service.ts:21-52` | Recorrência mensal da agenda calcula em UTC (H11) | P |
| A-3.5 | Médio | Audit | `tools/check-no-float.ts:12-32` | Não bloqueia `Number.parseFloat`, `Math.floor/ceil/trunc`, `+valor` (H18) | P |
| A-5.3 | Médio | Review | `baixas.service.ts:226-247` + 8 arquivos | Resíduo `to_regclass` em tabelas permanentes (H12) | P |
| A-5.4 | Médio | Review | `sessao.guard.ts:88`, `modulos.registry.ts:275`, `permissoes.service.ts:35` | 3 queries de guard por requisição sem cache (H14) | P |
| A-5.5 | Médio | Review | 28 `*.service.ts` | SQL/Kysely direto em serviços | G |
| A-5.6 | Médio | Review | `pessoas.repository.ts:376` | `throw new Error` de regra de negócio vira HTTP 500 | P |
| A-6.1 | Médio | Review | `package.json`, `tools/` | Ausência de gate `pg_dump --schema-only` (migração do zero) | P |
| A-6.2 | Médio | Review | `rotas-permissoes.test.ts:21-41` | Falta matriz HTTP `perfil × rota` (etapa 11.3 aberta) | M |
| A-7.3 | Médio | Review | `cadastrosApi.ts:438`, `operacoesApi.ts:301`, `produtividadeApi.ts:316` | 3 `fetch` diretos escapam do `cliente.ts` | P |
| A-7.4 | Médio | Review | Maioria das telas (`KanbanTarefasTab`, `NotasTab`, `AgendaTab`) | `useEffect` de fetch sem `AbortController` | M |
| A-7.5 | Médio | Review | `NotasTab.tsx:213-240`, `AgendaTab.tsx:86-95,204` | Notas sem restaurar/arquivar; Agenda sem edição/filtro semana/confirmação (H16) | P |
| A-7.6 | Médio | Review | `NotasTab.tsx:108`, `KanbanTarefasTab.tsx:93` | Tratamento de `409` restrito a Placas e Negócios | P |
| A-8.6 | Médio | Audit | `apps/api/api/index.ts:6-17` | Cache de promise rejeitada no cold start serverless | P |
| A-8.7 | Médio | Audit | `health.controller.ts:6-10` | `/health` estático sem `SELECT 1` nem métricas `01` §13 | P |
| A-8.8 | Médio | Audit | `.github/workflows/qualidade.yml:54-58` | CI sem E2E nem validação de `api/index.ts` | M |
| A-9.1 / A-1.6 | Médio | Review | `README.md:76-81`, `02_roadmap.md:228-445` | Documentação defasada (H17) | P |
| A-1.4, A-1.5, A-2.7, A-3.6, A-4.3..4.5, A-5.7, A-6.3, A-6.4, A-7.7, A-7.8, A-9.2, A-9.3 | Baixo | Ambos | Ver relatórios por etapa | Itens de manutenção, higiene, índices futuros e etapa 11.2 não commitada | P |

---

## 4. O que está bom, com evidência

- **Aritmética financeira exata (`bigint`):** 0 ocorrências de `_centavos: number`; encargos, pro rata, cotas, IPTU, reajuste (29/02), rescisão e repasse P1 conferem ao centavo (`etapa-3-dinheiro-financeiro.md`).
- **Invariantes de banco fortes:** 48 migrações reversíveis, 88 tabelas em `db/types.ts` batendo 1:1, 5 tabelas append-only protegidas por trigger (`0006`, `0012`, `0018`, `0023`, `0033`), trava de mês fechado incluindo `anexos` (`0028`), `anon`/`authenticated` revogados (`0001`).
- **Segurança base sólida:** Sessão/ICS com 32 bytes SHA-256, cookie `httpOnly`/`sameSite: lax`/`secure`, CSRF com `timingSafeEqual`, `CRON_SECRET` vazio rejeitado, CPF/CNPJ mascarado, `FiltroExcecoesGlobal` sem vazamento de stack, `magic-bytes.ts` em anexos, zero `dangerouslySetInnerHTML`.
- **Higiene e testes:** Zero `: any`, zero `TODO`/`FIXME`, zero `@ts-ignore`, 160 testes unitários/integração (Postgres real, sem mocks de DB) e 20 E2E passando. Backup/restore usa `PGPASSWORD` no `env` e recusa banco não vazio sem `--forcar`.

---

## 5. Spec × Código: divergências e qual lado corrigir

| Divergência | Onde | Qual lado corrigir | Motivo |
|---|---|---|---|
| `kanban_cards` sem `contrato_id` | `0042_kanban.ts:44-45` | **Código** (migração `0049`) | Decisão explícita `03` §1.3 e C1 |
| `repasses` exige `gerenciar` vs `escrever` | `repasses.controller.ts:39,53` | **Spec** (`01` §11.7) | Exigir `gerenciar` para transferir dinheiro é mais seguro |
| `GET /usuarios` sem `@RestritoAGestor()` | `usuarios.controller.ts:40` | **Código** | `01` §11.3 exige gestor |
| `STATUS_REPASSE` usa `cancelado` vs `estornado` | `financeiro.schemas.ts:248` | **Spec** (`01` §7.1) | Banco e testes já consolidados em `cancelado` |
| `e2e` sem viewport `375px` | `01` §12 vs `03` §1.3 | **Spec** (`01` §12) | Resolvido por C3 (desktop apenas ≥ 1280px) |
| Numeração de migrações no roadmap (`0019`–`0042` vs `0048`) | `02_roadmap.md` | **Spec** (`02_roadmap.md`) | Migrações reais já aplicadas até `0048_ajuda.ts` |

---

## 6. Riscos aceitos

- **P9 (sem limite de tentativas de login):** Risco aceito na v6, **mas agravado por H15 (A-2.3)** porque `falha_login` hoje adquire lock advisory global na tabela `auditoria`. Corrigir A-2.3 antes do deploy para isolar o risco.
- **P6 (planos pagos Vercel/Supabase):** Uso gratuito apenas em desenvolvimento; contratar planos pagos antes de qualquer uso comercial.
- **P2 (IRRF 2024-02):** Marcado "a validar com contador" em `db/seeds/irrf.ts:12`.

---

## 7. Plano de correção em ondas

- **Onda 0 (bloqueia o deploy — ~1 dia):** A-8.3/A-7.1 (CSP `style-src` + Tiptap `injectCSS: false`), A-8.1/A-1.1 (endpoint `GET /api/v1/jobs/executar-diario`), A-8.2 (bloquear `MemoriaArmazenamento` em produção + definir P3), A-8.4 (`trust proxy`), A-8.5/A-4.1 (`pg.Pool` `max`/`ssl` e remover `options` no pooler), A-8.6 (limpar cache de promise rejeitada em `api/index.ts`), A-2.3 (tirar `falha_login` do lock global de `auditoria`).
- **Onda 1 (antes de uso comercial — ~2 dias):** A-2.1 (IDOR anexos lead), A-2.2 (`LeadPolicy` sem e-mail/fail-open), A-3.2 (`FOR UPDATE` em `estornarBaixa` + retry `40001`/`40P01`), A-3.1 (5 bloqueios + justificativa no fechamento), A-3.3 (paginar `verificarCadeiaRazao`), A-5.1 (auditoria em ativar/desativar módulo), A-5.2 (soft delete + `antes` em `removerQuadro`), A-7.2 (401 global + `try/catch` `JSON.parse`), A-1.2 (`contrato_id` em `kanban_cards`), A-3.4 (recorrência mensal agenda em `America/Sao_Paulo`), contratar planos pagos (P6) e validar IRRF (P2).
- **Onda 2 (qualidade e manutenção):** A-5.3 (remover `to_regclass`), A-5.4 (cache curto em guards), A-7.3/A-7.4/A-7.5/A-7.6 (frontend `fetch`/Abort/Produtividade/409), A-2.6 (`escaparLike`), A-6.1/A-6.2 (etapas 11.2 e 11.3 + gate `pg_dump`), A-8.7/A-8.8 (`/health` + CI E2E), A-9.1/A-9.2 (`README.md` + remover `@dnd-kit/sortable`).

---

## 8. Perguntas para o usuário

1. **P3 (Anexos no Google Drive):** Para liberar a Onda 0, prefere (a) **Shared Drive / Google Workspace** com Service Account *(recomendado)*, (b) OAuth da conta do usuário, ou (c) manter anexos explicitamente "Desligado" no primeiro deploy?
2. **A-2.4 (Kanban e Tabelas Livres):** O modelo de produtividade é (a) **colaborativo da equipe** (qualquer usuário com `produtividade:escrever` edita) *(recomendado — só documentar)*, ou (b) restrito ao autor/gestor?
3. **A-1.3 (Repasses):** Manter `@Permite("financeiro", "gerenciar")` para autorizar/transferir repasses e atualizar `01` §11.7 *(recomendado)*, ou reduzir para `escrever`?

---

## 9. Resolução das hipóteses H1 a H18

| Id | Veredito | Referência |
|---|---|---|
| H1 | **Confirmada** | A-8.1, A-1.1 |
| H2 | **Confirmada** | A-8.2 |
| H3 | **Confirmada** | A-3.1, A-3.3 |
| H4 | **Confirmada** | A-1.2, A-4.2 |
| H5 | **Confirmada** | A-8.4 |
| H6 | **Confirmada** (agravada: 472 `style={{...}}` + Tiptap) | A-8.3, A-7.1 |
| H7 | **Confirmada** | A-2.2 |
| H8 | **Confirmada** | A-5.1 |
| H9 | **Confirmada** (agravada: TOCTOU em `estornarBaixa`) | A-3.2 |
| H10 | **Confirmada** (agravada: `options` vs Supavisor 6543) | A-8.5, A-4.1 |
| H11 | **Confirmada** | A-3.4 |
| H12 | **Confirmada** | A-5.3, A-3.6 |
| H13 | **Confirmada** | A-5.2 |
| H14 | **Confirmada** | A-5.4 |
| H15 | **Confirmada** (agravada por P9) | A-2.3 |
| H16 | **Refinada** (Kanban **tem** dnd-kit; Notas/Agenda confirmadas; 11.2 untracked) | A-1.5, A-7.5 |
| H17 | **Confirmada** | A-9.1, A-1.6 |
| H18 | **Parcialmente confirmada** (`check-no-float` tem lacunas, mas 0 floats encontrados) | A-3.5 |

*Hipóteses abertas sem evidência:* nenhuma.

---

## 10. Tabela de cobertura e apêndice de comandos

| Pasta | Cobertura |
|---|---|
| `apps/api/db/migrations`, `db/types.ts`, `db/seeds` | Lida por inteiro (48 migrações) |
| `apps/api/src/{nucleo,financeiro,anexos,jobs,shared-kernel,produtividade,negocios,avisos}` | Lida por inteiro (arquivos críticos) / amostrada |
| `apps/api/src/{cadastros,comercial,contratos,placas,operacoes,conciliacao,indicadores,ajuda,integracoes}` | Amostrada + varredura automatizada |
| `apps/web/src/{app,api,design,produtividade}` | Lida por inteiro |
| `apps/web/src` (demais módulos) | Amostrada + varredura automatizada |
| `packages/shared/src`, `tools/`, `e2e/`, `e2e-reais/`, configs raiz | Lida por inteiro |

**Comandos executados (Etapa 0):** `pnpm lint` (PASS, 1.6s), `pnpm typecheck` (PASS, 6.9s), `pnpm check:float` (PASS, 0.5s), `pnpm --filter @pinciara/web build` (PASS, 4.0s), `pnpm audit --prod` (1 moderate `uuid` em `exceljs`, 0.9s), `pnpm test` (PASS, 96 arquivos / 160 testes, 311.5s), `pnpm test:e2e` (PASS, 20 testes, 88.5s).
