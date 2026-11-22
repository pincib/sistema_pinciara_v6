# Etapa 1 — Aderência à Spec [Audit]

Regra de prevalência aplicada: `03_context.md` §1.3 > `03_context.md` §12 > `01_brain_system.md` > `02_roadmap.md`.

## Achados

### A-1.1 — Jobs agendados incompletos e rota do `vercel.json` inexistente (H1)
- **Severidade:** Alto
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `vercel.json:16-21`, `apps/api/src/jobs/jobs.controller.ts:1-27`, `apps/api/src/comercial/comercial.controller.ts:58-60`
- **O que está errado:** `vercel.json` configura cron para `/api/v1/jobs/executar-diario` (`0 6 * * *`), rota inexistente em `JobsController`. Vercel Cron chama via `GET`, mas `JobsController` só expõe `@Post`. Além disso, apenas 2 dos 7 jobs previstos em `01` §11.16 estão expostos (`ciclo-bimestral`, `alertas-vencimento`); faltam `lixeira-purga`, `regua-cobranca`, `sla-comercial`, `geracao-mensal` e `verificacao-razao`.
- **Cenário de falha:** Em produção na Vercel, o cron diário dispara `GET /api/v1/jobs/executar-diario` → `404 Not Found`; nenhum job periódico executa.
- **Evidência:** `vercel.json:18` (`"path": "/api/v1/jobs/executar-diario"`) vs `apps/api/src/jobs/jobs.controller.ts:16-26`.
- **Spec:** `01_brain_system.md` §11.16; `02_roadmap.md` 12.3.
- **Como corrigir (não aplicar):** Implementar os 5 jobs faltantes e expor `GET /api/v1/jobs/executar-diario` protegido por `@SomenteCron()`, gravando todas as execuções em `jobs_execucoes`.
- **Esforço:** M

### A-1.2 — `kanban_cards` viola decisão `03` §1.3 e C1: mantém `imovel_id` e omite `contrato_id` (H4)
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/db/migrations/0042_kanban.ts:44-45`
- **O que está errado:** `03` §1.3, §4.7, §6 e `docs/pendencias.md` C1 determinam que `kanban_cards` tenha vínculo opcional a `lead_id` e `contrato_id` (sem `imovel_id`). A migração `0042_kanban.ts` criou `imovel_id` e `lead_id`, omitindo `contrato_id`.
- **Cenário de falha:** Usuário não consegue vincular um card do Kanban de tarefas a um contrato.
- **Evidência:** `apps/api/db/migrations/0042_kanban.ts:44-45` (`imovel_id`, `lead_id`; sem `contrato_id`).
- **Spec:** `03_context.md` §1.3, §4.7, §6; `docs/pendencias.md` C1.
- **Como corrigir (não aplicar):** Criar migração `0049_*` (sem editar `0042`) adicionando `contrato_id integer REFERENCES public.contratos(id) ON DELETE SET NULL` e expor no service/schemas/UI.
- **Esforço:** P

### A-1.3 — Divergências de permissão em rotas contra `01` §11
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/financeiro/repasse/repasses.controller.ts:39,53`, `apps/api/src/comercial/comercial.controller.ts:58-60`, `apps/api/src/nucleo/usuarios/usuarios.controller.ts:40`
- **O que está errado:** (1) `POST /financeiro/repasses/:id/autorizar` e `/transferir` exigem `@Permite("financeiro", "gerenciar")` em vez de `escrever` (`01` §11.7); (2) `POST /comercial/sla/processar` exige `@Permite("comercial", "gerenciar")` em vez de `jobs` (`01` §11.9); (3) `GET /usuarios` usa `@Permite("nucleo", "ler")` sem `@RestritoAGestor()` (`01` §11.3 exige gestor).
- **Cenário de falha:** Perfil Financeiro com `escrever` recebe `403` ao autorizar/transferir repasses; job de SLA não consegue invocar a rota via `CRON_SECRET`; não-gestor com `nucleo.ler` poderia listar usuários.
- **Evidência:** `repasses.controller.ts:39,53`, `comercial.controller.ts:58-60`, `usuarios.controller.ts:40`.
- **Spec:** `01_brain_system.md` §11.3, §11.7, §11.9.
- **Como corrigir (não aplicar):** Alinhar decorators à spec (ou atualizar `01` §11 se `gerenciar` em repasses for intencional — parece mais seguro para transferência, mas precisa estar explícito).
- **Esforço:** P

### A-1.4 — Variáveis de ambiente divergentes entre `01` §14, `.env.example` e código
- **Severidade:** Baixo
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/anexos/anexos.module.ts:21`, `tools/backup-lib.ts:86`, `.env.example:1-24`
- **O que está errado:** O código lê `ANEXOS_DRIVER` e `DEV_DOCKER_CONTAINER`, ausentes em `.env.example` e `01` §14. Já `SESSAO_SEGREDO`, `GOOGLE_DRIVE_PASTA_ID`, `GOOGLE_CREDENCIAL`, `APP_URL` e `FUSO_HORARIO` constam em `.env.example` mas não são lidas no código.
- **Cenário de falha:** Operador configurando produção via `.env.example` não configura `ANEXOS_DRIVER`.
- **Evidência:** Busca por `process.env` em `apps/api/src`, `apps/web/src`, `packages/shared/src`, `tools/`.
- **Spec:** `01_brain_system.md` §14.
- **Como corrigir (não aplicar):** Sincronizar `.env.example` e `01` §14 com as variáveis realmente lidas e sinalizar as pendentes de P3.
- **Esforço:** P

### A-1.5 — Etapa `11.2` em andamento no working tree sem commit nem `[x]` (H16)
- **Severidade:** Baixo
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `e2e/acessibilidade-rotas.spec.ts` (untracked), `docs/v6/02_roadmap.md:534-537`
- **O que está errado:** Todas as etapas `[x]` (`0.1`–`11.1`) têm entrega, testes e `docs/progresso/`. Porém há trabalho local não commitado da etapa `11.2` (`e2e/acessibilidade-rotas.spec.ts` + 4 arquivos modificados em `apps/web/src/`) sem `docs/progresso/11-2-*.md` nem `[x]`.
- **Cenário de falha:** Árvore suja pode causar confusão ou perda de alterações.
- **Evidência:** `git status --short` e `docs/progresso/`.
- **Spec:** `02_roadmap.md` §0.1 e 11.2.
- **Como corrigir (não aplicar):** Finalizar o aceite de `11.2`, registrar em `docs/progresso/` e commitar.
- **Esforço:** P

### A-1.6 — Documentação defasada em `README.md` e numeração de migrações em `02_roadmap.md` (H17)
- **Severidade:** Baixo
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `README.md:76-80`, `docs/v6/02_roadmap.md:228-445`
- **O que está errado:** `README.md:80` diz que `10.2`–`10.14` estão em construção; `02_roadmap.md` numera migrações de `0019` a `0042`, enquanto o banco real vai de `0001_base.ts` a `0048_ajuda.ts` (deslocado desde `0019_modelos_contrato.ts`).
- **Cenário de falha:** Desenvolvedores seguem referências desatualizadas.
- **Evidência:** `README.md:80`, listagem de `apps/api/db/migrations/`.
- **Spec:** `01_brain_system.md` (sincronia docs × código).
- **Como corrigir (não aplicar):** Atualizar `README.md` e adicionar nota de mapeamento no `02_roadmap.md`.
- **Esforço:** P

## Resumo de pendências P1–P20 e C1–C9
- **P1–P20:** P13, P14, P15, P18, P19 resolvidas; P4 padrão definido; P9 risco aceito; demais abertas conforme `docs/pendencias.md` (P20 visível como `?? docs/v6/`).
- **C1–C9:** C1 violada no banco (`0042_kanban.ts` sem `contrato_id`, ver A-1.2); C2–C9 coerentes.

## Arquivos lidos
`docs/v6/01_brain_system.md`, `docs/v6/03_context.md`, `docs/v6/02_roadmap.md`, `docs/pendencias.md`, `vercel.json`, `.env.example`, `README.md`, `apps/api/src/jobs/jobs.controller.ts`, `apps/api/db/migrations/0042_kanban.ts`, `e2e/acessibilidade-rotas.spec.ts`, controllers da API.
