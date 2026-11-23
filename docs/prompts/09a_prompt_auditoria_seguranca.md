# 09A — Prompt de auditoria de segurança (somente leitura) — Plataforma Pinciara v6

Realize uma auditoria profunda de segurança **somente leitura** em `apps/api`, `apps/web`, `packages/shared`, configurações e dependências, mapeando todas as falhas existentes antes do teste de invasão (pentest). **Não altere nenhum arquivo de código do sistema**; gere apenas o relatório de achados.

## 1. Skills e Subagentes obrigatórios
- **Skills (leia todas antes de iniciar):**
  - `security-review` (auditoria sistemática OWASP, injeção, XSS, auth, authz, criptografia)
  - `investigate-first` (diagnóstico baseado em evidência antes de concluir)
  - `ponytail-audit` (varredura de bugs críticos, falhas de segurança e risco sob carga real)
  - `modern-web-guidance` (segurança frontend: sanitização HTML, DOM XSS, cookies/storage)
  - `supabase-postgres-best-practices` (boas práticas de segurança SQL/Postgres, queries e locks)
  - `sonar-analyze` e `sonar-dependency-risks` (varredura estática de vulnerabilidades, segredos vazados e riscos SCA em dependências; use também `sonar-list-issues` se o projeto estiver integrado no SonarQube)
- **Subagentes:**
  - `research`: paralelizar a leitura do codebase em frentes independentes (rotas/auth/RBAC, SQL/financeiro/uploads, frontend/headers/deps).

## 2. Regras e restrições
- **Somente leitura no código:** não edite `apps/`, `packages/`, `package.json` nem migrações.
- **Zero falsos positivos por chute:** todo achado precisa de evidência exata (`arquivo:linha`) e explicação objetiva da causa raiz.
- **Foco defensivo:** documente a mecânica da vulnerabilidade e o impacto para motivar a correção; não gere scripts ofensivos ou payloads de ataque.
- **Saída única:** salve o relatório completo em `docs/revisao/AUDITORIA-SEGURANCA-PENTEST.md`.

## 3. Perguntas ao usuário (antes de iniciar, se houver dúvida)
- Quais endpoints devem permanecer intencionalmente públicos além do login (ex: healthcheck, `.ics`, webhooks)?
- O deploy em produção roda atrás de reverse proxy (Nginx, Cloudflare, Caddy) que já injeta TLS/HSTS ou a API precisa cuidar disso diretamente?
- Há algum arquivo `.env.example` ou configuração de produção (Docker/Compose) que também deve entrar na auditoria?

## 4. Ordem de execução

### Passo 1 — Inventário de superfície de ataque (`research`)
- Mapeie 100% das rotas HTTP em `apps/api`, listando método, caminho, middlewares aplicados (auth, CSRF, RBAC, rate limit) e se há validação de schema.
- Liste arquivos de configuração (`docker-compose*`, `Dockerfile*`, `.env*`, Vite/Node configs).

### Passo 2 — Autenticação, Sessão, CSRF e Controle de Acesso (RBAC / IDOR)
- Revise criação, rotação, expiração e revogação de sessões/tokens; verifique flags de cookie (`HttpOnly`, `Secure`, `SameSite`).
- Verifique cobertura de proteção CSRF em todas as rotas mutáveis (`POST`, `PUT`, `PATCH`, `DELETE`).
- Audite cada endpoint com parâmetro `:id` ou escopo de usuário/corretor/tenant contra **IDOR** e escalação horizontal/vertical de privilégio.
- Verifique hash de senhas, política de bloqueio/brute-force e vazamento por enumeração de usuários.

### Passo 3 — Validação de entrada, Injeção (SQL/NoSQL/Command), XSS e Uploads
- Verifique todas as queries SQL quanto à parametrização estrita (busque interpolações, `ORDER BY` dinâmico não validado, `LIKE` sem escape).
- Verifique validação de body/query/params (mass assignment, campos extras aceitos, coerção inesperada).
- Em `apps/web`, busque `dangerouslySetInnerHTML`, `innerHTML`, URLs dinâmicas (`javascript:`), `target="_blank"` sem `rel="noopener noreferrer"` e armazenamento de dados sensíveis em `localStorage`/`sessionStorage`.
- Em upload/download de anexos: verifique validação de MIME real (magic bytes), extensão, limite de tamanho, path traversal, nomes de arquivo e headers de resposta (`Content-Disposition`, `X-Content-Type-Options`).

### Passo 4 — Headers HTTP, CORS, Rate Limit, Logs e Exposição de Erros
- Inspecione headers de resposta (`CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `HSTS`).
- Verifique política de CORS (origens dinâmicas refletidas, `*` com `credentials: true`).
- Verifique cobertura de rate limiting em login, exportações, buscas pesadas e rotas públicas.
- Verifique handlers de erro (vazamento de stack trace/SQL) e logs (vazamento de senhas, cookies, tokens, PII).

### Passo 5 — Integridade Financeira, Concorrência e Auditoria
- Audite fluxos críticos (baixa, estorno, repasse, fechamento de mês, geração de cobranças) quanto a race conditions (ausência de lock transacional / idempotência), valores negativos/zero e manipulação de totais no cliente.
- Verifique integridade da trilha de auditoria e encadeamento de hash (possibilidade de bypass ou adulteração).

### Passo 6 — Dependências, Verificadores Locais e Segredos
- Rode `pnpm audit` (somente leitura) e `sonar-dependency-risks` para listar vulnerabilidades conhecidas por severidade.
- Rode os verificadores de integridade do próprio projeto (somente leitura):
  - `pnpm verificar:auditoria`
  - `pnpm verificar:razao`
  - `pnpm check:float`
  - `pnpm check:schema`
- Use `sonar-analyze` nos arquivos críticos de `apps/api` (auth, sessão, RBAC, uploads, financeiro) e procure segredos hardcoded, chaves default fracas, fallbacks inseguros (`|| 'secret'`) e configurações de debug ativas.

## 5. Formato obrigatório do relatório (`docs/revisao/AUDITORIA-SEGURANCA-PENTEST.md`)
Estruture o arquivo com:
1. **Resumo executivo:** contagem por severidade (Crítica, Alta, Média, Baixa) e prontidão para pentest.
2. **Matriz de achados** (ordenados da maior para a menor severidade). Para cada item:
   - **ID:** `SEC-001`, `SEC-002`, ...
   - **Severidade:** Crítica | Alta | Média | Baixa
   - **Categoria:** (ex: IDOR, CSRF, SQLi, XSS, Upload, Rate Limit, Race Condition, Config)
   - **Localização:** `caminho/do/arquivo.ts:linha`
   - **Evidência / Causa raiz:** explicação direta do que o código faz hoje.
   - **Impacto:** o que pode ser comprometido.
   - **Correção recomendada:** mudança defensiva exata esperada.
3. **Resultado do `pnpm audit`:** pacotes afetados e severidade.
4. **Áreas verificadas sem achados:** lista curta do que já está sólido (para evitar retrabalho).

## 6. Verificação final antes de encerrar
- Confirme via `git status` que nenhum arquivo de código foi modificado (apenas `docs/revisao/AUDITORIA-SEGURANCA-PENTEST.md` criado).
