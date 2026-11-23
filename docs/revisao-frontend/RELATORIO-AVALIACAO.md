# Relatório de Avaliação do Frontend — Plataforma Pinciara v6

Data: 2026-11-23 · Branch: `prompt-avaliacao-frontend` · Escopo: `apps/web`

## 1. Resultado

Etapas 0 a 5 concluídas. Todos os achados `bloqueia uso` e `confuso` identificados foram corrigidos sem adicionar dependências, sem alterar tokens visuais (`apps/web/src/design/tokens.css`), `packages/shared`, rotas ou contratos HTTP.

Exceção autorizada pelo usuário na Etapa 0: formatação Biome (`pnpm biome format --write`) em 3 arquivos de `apps/api` que bloqueavam `pnpm lint` global antes do início da avaliação (`auth.service.ts`, `seguranca-pentest.spec.ts`, `vistorias.repository.ts`), sem alteração de lógica.

---

## 2. Achados corrigidos

| # | Severidade | Onde | Correção |
|---|---|---|---|
| 1 | `bloqueia uso` | `apps/web/src/shell/SinoAvisos.tsx:141` | Link "Ver todos os avisos e preferências" corrigido de `/ajuda?aba=avisos` para `/avisos`. Adicionada asserção em `apps/web/src/shell/shell.test.tsx`. |
| 2 | `confuso` | `apps/web/src/cadastros/PessoaFichaPage.tsx:312-318, 553` e `apps/web/src/design/componentes/FormularioGrade.tsx:17,39` | Adicionada prop opcional `ocultarSalvar` em `FormGrade`; botão "Salvar alterações" e formulário de avaliação de prestador agora ficam ocultos sem permissão `cadastros.escrever`. |
| 3 | `confuso` | `LeadFichaPage.tsx:509`, `ManutencoesTab.tsx:427,440`, `VistoriasTab.tsx:244`, `KanbanTarefasTab.tsx:326`, `NotasTab.tsx:345`, `TabelasLivresTab.tsx:251` | Adicionado `.catch(() => notificar("erro", ...))` nas 6 promises `.then()` sem tratamento de erro. |
| 4 | `cosmético` | `apps/web/src/design/base.css:50, 107` | Substituído `border-radius: 6px` por `border-radius: var(--radius)` (8 px), conforme decisão #2 em `docs/revisao-frontend/CARACTERISTICAS-FRONTEND.md`. |
| 5 | Segurança (Etapa 4) | `apps/web/src/negocios/ProprietarioNegociosPainel.tsx:308` | Adicionada guarda `linkWa?.url.startsWith("https://")` antes de renderizar `<a href={linkWa.url}>`. |

---

## 3. Achados deixados e motivo

| Onde | Motivo |
|---|---|
| `apps/web/src/dashboards/InicioPage.tsx:66` (`Bem-vindo, {sessao.usuario.nome}`) | Achado `cosmético`. 3 testes existentes (`dashboards.test.tsx:166`, `e2e/dashboards.spec.ts:155`, `e2e/nucleo.spec.ts:165`) verificam explicitamente `/Bem-vindo, Maria Gestora/i`, e a regra §3 proíbe alterar testes para passar. |
| `apps/web/src/comercial/ComercialPage.tsx:106-118` (7 requisições na abertura) | Fora do critério de ganho >= 5 % no bundle/carregamento da rota inicial (`web-perf`, Etapa 4). Mantido sem refactor para evitar churn. |
| Telas mobile (< 1280 px) | Fora do escopo (decisão #1 de `CARACTERISTICAS-FRONTEND.md`). |

---

## 4. Antes e depois (bundle e testes)

| Métrica | Antes (Etapa 0) | Depois (Etapa 5) |
|---|---|---|
| `apps/web/dist` (total) | `1.811,54 KB` (1.855.017 bytes) | `1.811,97 KB` (1.855.459 bytes) |
| `dist/assets/index.js` | `314.89 kB` (gzip `93.47 kB`) | `314.91 kB` (gzip `93.49 kB`) |
| `dist/assets/index.css` | `20.64 kB` (gzip `4.43 kB`) | `20.64 kB` (gzip `4.43 kB`) |
| Testes unitários (`@pinciara/web`) | 16 arquivos, 44 passando | 16 arquivos, 44 passando (com nova asserção `/avisos` em `shell.test.tsx`) |
| Testes E2E (`pnpm test:e2e`) | — | **20/20 passando** (`1.6m`), incluindo `e2e/acessibilidade-rotas.spec.ts` claro e escuro |

---

## 5. Prova dos comandos (Etapa 5)

| Comando | Status | Saída resumida |
|---|---|---|
| `pnpm lint` | Verde (exit 0) | `biome check .`: 552 arquivos, 0 erros, 0 avisos |
| `pnpm typecheck` | Verde (exit 0) | `packages/shared`, `apps/web`, `apps/api` e `tsconfig.tools.json` sem erros |
| `pnpm --filter @pinciara/web test` | Verde (exit 0) | 16 arquivos, 44 testes passando |
| `pnpm check:float` | Verde (exit 0) | Sem violações |
| `pnpm --filter @pinciara/web build` | Verde (exit 0) | `vite build` em `1.91s` (`1.811,97 KB`) |
| `pnpm test:e2e` | Verde (exit 0) | `20 passed (1.6m)` (Playwright + Axe claro/escuro em todas as rotas) |

Observação: `pnpm test` completo na raiz (incluindo `apps/api`) não foi executado por depender do PostgreSQL local (Docker porta 5436), já registrado como indisponível em `docs/revisao-frontend/RELATORIO-REFINO.md`.
