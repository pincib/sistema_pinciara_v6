# GEMINI.md — Plataforma Pinciara v6

## Segurança e Verificação (obrigatório em auditorias e alterações sensíveis)
- **Skills de segurança:** priorize `security-review`, `supabase-postgres-best-practices` (Postgres puro), `modern-web-guidance`, `sonar-analyze` e `sonar-dependency-risks`.
- **Scripts de integridade do repositório (`package.json`):**
  - `pnpm verificar:auditoria` — valida trilha de auditoria e encadeamento de hash.
  - `pnpm verificar:razao` — valida integridade do razão financeiro.
  - `pnpm check:float` — garante ausência de float em cálculos monetários.
  - `pnpm check:schema` — valida consistência de schema.
  - `pnpm audit --audit-level=high` — verifica vulnerabilidades em dependências.
- **Stack:** PostgreSQL (`pg`), monorepo `pnpm` (`apps/api`, `apps/web`, `packages/shared`). Não usar ferramentas/regras de Firebase/Firestore neste projeto.
