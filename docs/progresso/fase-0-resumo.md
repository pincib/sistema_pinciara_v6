# Fase 0 — Fundação (Marco M0)

**Etapas concluídas:** `0.1`, `0.2`, `0.3`, `0.4`, `0.5`, `0.6`, `0.7`, `0.8`, `0.9`
**Testes:** unitários 32 · contrato de rotas 2 · integração Postgres real 7 · E2E Playwright + axe 1 · resultado de `pnpm qualidade` → verde
**Commits:**
- `817f689` etapa 0.1: repositório e monorepo
- `cb5d21e` etapa 0.2: pacote shared-kernel (núcleo de valores)
- `442797f` etapa 0.3: ferramenta check-no-float
- `70b81a8` etapa 0.4: docker compose de desenvolvimento
- `e8df356` etapa 0.5: API NestJS, esqueleto, erros, validação e handler da Vercel
- `5234dad` etapa 0.6: banco, migrações e base de SQL
- `56f22d0` etapa 0.7: registro de módulos (ModuleRegistry)
- `418fe09` etapa 0.8: esqueleto do frontend (Vite + React)
- `etapa 0.9` (commit atual de fechamento da fase)

## Pendências abertas (ids de docs/pendencias.md)
- `P1`–`P17`, `P20` registradas em `docs/pendencias.md` (nenhuma bloqueia o início da Fase 1).

## Riscos conhecidos
- Empacotamento serverless da função NestJS na Vercel (`@vercel/node` e `emitDecoratorMetadata`) deverá ser validado no primeiro deploy da fase 12 (mitigável com build prévio via `tsc`).
- Repositório Git aninhado em `docs/v6/.git` preservado sem alteração (`P20`); checkboxes em `docs/v6/02_roadmap.md` são atualizados localmente no diretório de trabalho.

## Próxima fase
- **Fase 1 — Núcleo (`1.1` a `1.8`):** usuários com argon2id, sessão no banco com CSRF, matriz de permissões e guard, auditoria append-only com hash encadeado, campos personalizados, listas e configurações de cadastro, lixeira + busca global mascarada e backup/restore local.
