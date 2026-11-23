# 09 — Prompt de segurança máxima e hardening — Plataforma Pinciara v6

Realize auditoria e hardening completo de segurança em `apps/api`, `apps/web` e `packages/shared`, preparando o sistema para teste de invasão (pentest).

## 1. Skills e Subagentes recomendados
- **Skills:** leia `security-review`, `investigate-first`, `surgical-patch` e `ponytail`.
- **Subagentes:**
  - `research`: mapear todas as rotas da API, middlewares de auth/CSRF/RBAC, uploads, queries SQL e pontos de renderização HTML no frontend.
  - `self` (ou execução direta): aplicar correções e escrever testes de regressão de segurança.

## 2. Regras e restrições
- **Não remova funcionalidades ou rotas existentes.** Corrija vulnerabilidades e endureça validações mantendo contratos legítimos.
- Nunca exponha stack traces, segredos, tokens ou detalhes internos em respostas HTTP de erro.
- Não enfraqueça asserções de testes existentes.

## 3. Perguntas ao usuário (antes de começar, se houver dúvida)
- Qual a política de CORS esperada em produção (domínios exatos permitidos)?
- Há algum endpoint que precisa permanecer público (ex: webhook, healthcheck, link `.ics`) além do login?
- Qual o limite máximo de tamanho (MB) e extensões permitidas para upload de anexos?

## 4. Ordem de execução

### Passo 1 — Inventário de superfície de ataque (Subagente `research`)
- Liste todas as rotas em `apps/api`, verificando quais têm middleware de autenticação, CSRF e checagem de permissão/RBAC.
- Mapeie queries SQL, uploads/downloads, headers HTTP, rate limiting e `dangerouslySetInnerHTML` / links no `apps/web`.

### Passo 2 — Autenticação, Sessão, CSRF e RBAC (`apps/api`)
- Garanta cookies de sessão com `HttpOnly`, `Secure` (em produção), `SameSite=Lax`/`Strict`, expiração e rotação de ID de sessão no login.
- Valide proteção CSRF em 100% das rotas mutáveis (`POST`, `PUT`, `PATCH`, `DELETE`).
- Audite RBAC e **IDOR**: garanta que todo acesso/alteração por ID valide propriedade/escopo do usuário/tenant.
- Garanta hash forte de senha e resposta uniforme no login/recuperação (anti-enumeração).

### Passo 3 — Validação de entrada, SQL/XSS e Upload
- Valide payloads, query e path params com schemas estritos (rejeitando campos extras).
- Confirme 100% de queries parametrizadas (zero interpolação de strings).
- No `apps/web`, sanitize qualquer HTML/Markdown e garanta `rel="noopener noreferrer"` em links externos.
- Em upload/download: valide magic bytes (MIME real), extensão, tamanho máximo, sanitize nome do arquivo (anti path traversal) e envie `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff`.

### Passo 4 — Headers HTTP, Rate Limit, Logs e Integridade Financeira
- Configure headers (`CSP` restritiva, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `HSTS` em produção).
- Aplique rate limit rigoroso em login, recuperação de senha, exportações e rotas sensíveis.
- Restrinja CORS às origens explícitas de ambiente (nunca `*` com credenciais).
- Remova dados sensíveis dos logs e garanta erro genérico para status 500.
- Verifique locks transacionais / idempotência em baixas, estornos, repasses e fechamento de mês (anti race condition) e integridade da trilha de auditoria.

### Passo 5 — Dependências
- Rode `pnpm audit` e atualize/corrija vulnerabilidades altas e críticas.

## 5. Testes e Verificações obrigatórias
1. **Testes de regressão de segurança:** crie/atualize testes na API cobrindo tentativa de IDOR, bypass de RBAC, payload inválido, CSRF ausente e upload inválido.
2. **Checagens:**
   - `pnpm audit --audit-level=high`
   - `pnpm lint`
   - `pnpm typecheck`
   - `pnpm build`
   - `pnpm test`
   - `pnpm test:e2e`
3. **Entregável:** resumo objetivo dos achados corrigidos por severidade (Crítica, Alta, Média) com arquivo e linha.
