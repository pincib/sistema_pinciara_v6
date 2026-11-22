# Etapa 8 — Prontidão para Produção [Audit]

**Veredito:** **NÃO PRONTO PARA PRODUÇÃO (NO-GO).**

Há **3 bloqueadores críticos** que quebram a aplicação ou causam perda de dados imediatamente após o deploy na Vercel, além de **2 achados altos** de infraestrutura/segurança.

## Bloqueadores de deploy (Onda 0)

### A-8.1 — Vercel Cron aponta para rota inexistente e verbo HTTP incompatível (H1)
- **Severidade:** Crítico
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `vercel.json:16-21`, `apps/api/src/jobs/jobs.controller.ts:16-26`
- **O que está errado:** O `vercel.json` agenda `GET /api/v1/jobs/executar-diario` diariamente (`0 6 * * *`), mas `JobsController` expõe apenas `@Post("ciclo-bimestral")` e `@Post("alertas-vencimento")`.
- **Cenário de falha:** Vercel Cron dispara `GET /api/v1/jobs/executar-diario` → API responde `404 Not Found`; nenhum job roda em produção.
- **Evidência:** `vercel.json:18` (`"path": "/api/v1/jobs/executar-diario"`) vs `jobs.controller.ts:16,22` (`@Post("ciclo-bimestral")`, `@Post("alertas-vencimento")`). A spec (`01` §11.16) prevê 7 jobs.
- **Spec:** `01_brain_system.md` §11.16; `docs/pendencias.md` P5.
- **Como corrigir (não aplicar):** Expor endpoint `GET /api/v1/jobs/executar-diario` protegido por `CRON_SECRET` que orquestra os jobs ativos com idempotência e registro em `jobs_execucoes`.
- **Esforço:** M

### A-8.2 — Anexos usam armazenamento em memória por padrão em produção (H2)
- **Severidade:** Crítico
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/anexos/anexos.module.ts:18-26`, `apps/api/src/anexos/armazenamento.port.ts:59-78`, `.env.example`
- **O que está errado:** Sem `ANEXOS_DRIVER=drive`, o módulo instancia `MemoriaArmazenamento` silenciosamente (retornando `memory://`). Com `ANEXOS_DRIVER=drive`, instancia `DriveArmazenamentoDesligado`, que lança `DominioErro("DESLIGADO")`. A variável `ANEXOS_DRIVER` nem consta no `.env.example`.
- **Cenário de falha:** Usuário sobe anexo em produção serverless → arquivo salvo em RAM volátil → perdido no próximo cold start ou em outra instância.
- **Evidência:** `anexos.module.ts:20-25` faz fallback para `MemoriaArmazenamento`; `armazenamento.port.ts:59-78` não possui implementação real do Google Drive.
- **Spec:** `01_brain_system.md` §11.6; `docs/pendencias.md` P3, P4.
- **Como corrigir (não aplicar):** Em produção (`NODE_ENV=production`), falhar explicitamente com estado "Desligado" quando o driver real não estiver configurado, nunca cair em `MemoriaArmazenamento`; documentar `ANEXOS_DRIVER` em `.env.example` e implementar o driver do Drive após decisão de P3.
- **Esforço:** P (trava de segurança) / G (driver Drive real)

### A-8.3 — CSP em `vercel.json` bloqueia 472 estilos inline do frontend (H6)
- **Severidade:** Crítico
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `vercel.json:27-29`, `apps/web/src` (472 ocorrências de `style={{...}}`)
- **O que está errado:** O header `Content-Security-Policy` define `style-src 'self'` sem `'unsafe-inline'`, bloqueando todos os estilos inline do React (`style={{...}}`), Recharts e TipTap/ProseMirror.
- **Cenário de falha:** Deploy na Vercel → navegador aplica o header CSP → layout, gráficos Recharts e editor TipTap perdem estilização inline (não capturado em E2E porque o Vite preview não aplica `vercel.json`).
- **Evidência:** `vercel.json:28` (`style-src 'self'`); varredura em `apps/web/src` encontrou 472 ocorrências de `style={{...}}` (ex.: `AjudaPage.tsx:94,98,111,115`).
- **Spec:** `01_brain_system.md` §14.
- **Como corrigir (não aplicar):** Adicionar `'unsafe-inline'` a `style-src` no `vercel.json` (ou migrar estilos inline para classes CSS e usar nonce/hash para bibliotecas).
- **Esforço:** P

---

## Demais achados de produção

### A-8.4 — Express sem `trust proxy` atrás da Vercel (H5)
- **Severidade:** Alto
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/app.factory.ts:8-21`
- **O que está errado:** O Express desabilita `x-powered-by`, mas não configura `trust proxy`.
- **Cenário de falha:** Atrás do proxy da Vercel, `req.ip` registra o IP do proxy em vez do cliente na auditoria e `req.protocol` pode não refletir HTTPS para cookies `Secure`.
- **Evidência:** `app.factory.ts:16-20` chama apenas `instanciaHttp.disable?.("x-powered-by")`.
- **Spec:** `01_brain_system.md` §14.
- **Como corrigir (não aplicar):** Adicionar `instanciaHttp.set?.("trust proxy", 1)` em `app.factory.ts`.
- **Esforço:** P

### A-8.5 — Pool `pg` sem `max`, `ssl` nem timeouts para serverless/Supabase (H10)
- **Severidade:** Alto
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/shared-kernel/banco.ts:26-29`
- **O que está errado:** `new pg.Pool({ connectionString, options: "-c search_path=public" })` não define `max`, `ssl`, `idleTimeoutMillis` nem `connectionTimeoutMillis`.
- **Cenário de falha:** Sob concorrência em Vercel Serverless + Supabase, o padrão `max: 10` por função esgota conexões do pooler; conexões com Supabase exigindo TLS podem falhar sem `ssl`.
- **Evidência:** `banco.ts:26-29`.
- **Spec:** `01_brain_system.md` §14.
- **Como corrigir (não aplicar):** Configurar `max` baixo via env (ex.: `DB_POOL_MAX`, padrão 2–5 em serverless), `idleTimeoutMillis`, `connectionTimeoutMillis` e `ssl` quando não for conexão local.
- **Esforço:** P

### A-8.6 — Cache de promise rejeitada no handler serverless da Vercel
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/api/index.ts:6-17`
- **O que está errado:** `handlerEmCache` armazena a `Promise<HandlerHttp>` sem limpar o cache em caso de rejeição.
- **Cenário de falha:** Falha transitória no cold start (`criarAplicacaoNest()` / `app.init()`) envenena a instância serverless permanentemente até reciclagem.
- **Evidência:** `apps/api/api/index.ts:6-17` atribui `handlerEmCache = ...` sem `.catch(() => { handlerEmCache = null; ... })`.
- **Spec:** Sem regra escrita.
- **Como corrigir (não aplicar):** Limpar `handlerEmCache = null` no bloco `catch` antes de relançar o erro.
- **Esforço:** P

### A-8.7 — Observabilidade incompleta (`/health` raso e sem métricas)
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/health/health.controller.ts:6-10`, `apps/api/src/shared-kernel/logger.ts:16-34`
- **O que está errado:** `GET /api/v1/health` retorna `{ ok: true }` sem testar conectividade com o PostgreSQL (`SELECT 1`), e não há coleta/exposição das métricas simples previstas em `01` §13.
- **Cenário de falha:** Banco cai ou perde credenciais → healthcheck continua respondendo `200 OK`.
- **Evidência:** `health.controller.ts:6-10` retorna objeto estático.
- **Spec:** `01_brain_system.md` §13.
- **Como corrigir (não aplicar):** Executar `SELECT 1` com timeout curto em `/health` (ou endpoint `/health/ready`) e registrar métricas básicas de latência/erro.
- **Esforço:** P

### A-8.8 — CI não executa testes E2E nem valida entrypoint serverless
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `.github/workflows/qualidade.yml:54-58`
- **O que está errado:** O workflow executa `pnpm qualidade` e `pnpm --filter @pinciara/web build`, mas não executa `pnpm test:e2e` nem testa o bundle/entrypoint `api/index.ts`.
- **Cenário de falha:** Regressões de UI, roteamento ou cold start na Vercel passam pelo CI sem detecção.
- **Evidência:** `.github/workflows/qualidade.yml:54-58`.
- **Spec:** `02_roadmap.md` Fase 11 / 12.
- **Como corrigir (não aplicar):** Adicionar job de E2E (Playwright) e checagem de compilação do handler `api/index.ts`.
- **Esforço:** M

## O que está bom
- **Backup e Restauração (`tools/backup.ts`, `tools/restaurar.ts`, `tools/backup-lib.ts`):** Senha passada via `PGPASSWORD` no ambiente do processo filho (`backup-lib.ts:75,79,89`), nunca em `argv`; restauração recusa banco não vazio sem `--forcar` (`backup-lib.ts:173-178`). Ressalva: `maxBuffer` de 256 MB (`backup-lib.ts:81,93`) exigirá streaming quando o banco crescer.
- **Logger JSON (`apps/api/src/shared-kernel/logger.ts:16-34`):** Estruturado em JSON com sanitização.
- **Lembrete P6 (`docs/pendencias.md`):** Planos pagos da Vercel e Supabase continuam pendentes antes de qualquer uso comercial.

## Arquivos lidos
`vercel.json`, `api/index.ts`, `apps/api/api/index.ts`, `apps/api/src/app.factory.ts`, `apps/api/src/shared-kernel/banco.ts`, `apps/api/src/shared-kernel/logger.ts`, `apps/api/src/health/health.controller.ts`, `apps/api/src/anexos/anexos.module.ts`, `apps/api/src/anexos/armazenamento.port.ts`, `apps/api/src/jobs/jobs.controller.ts`, `.github/workflows/qualidade.yml`, `tools/backup.ts`, `tools/restaurar.ts`, `tools/backup-lib.ts`, `.env.example`, `docker-compose.yml`.
