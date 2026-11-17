# Etapa 0.8 — Esqueleto do frontend (Vite + React)

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 0.8"`

## O que foi feito
- Configurado `apps/web` com Vite 8, React 19, TypeScript estrito, `react-router` (client-side, sem SSR), proxy `/api` para a API local e ícones `lucide-react` locais (sem CDN).
- Implementados todos os tokens de cores, superfícies, estados e navegação do `DESIGN.md §3` em `apps/web/src/design/tokens.css`, definindo claro em `:root` e escuro tanto via `@media (prefers-color-scheme: dark)` em `:root:not([data-theme="light"])` quanto via `:root[data-theme="dark"]`.
- Implementado gerenciador e alternador de tema em `apps/web/src/design/tema.ts` (`useTema`), sincronizando `data-theme`, `<meta name="color-scheme">`, `localStorage` (com `try/catch`) e evento `storage`, revertendo ao sistema quando a escolha coincide no clique (sem limpeza retroativa).
- Implementado cliente HTTP tipado em `apps/web/src/api/cliente.ts` com `credentials: "include"`, token CSRF em memória (`X-CSRF-Token` nas mutações) e mapeamento do envelope de erro `{ erro }`.
- Criados estilos base acessíveis (`base.css`), skip link, página de exemplo (`App.tsx`), testes unitários (`vitest` + Testing Library + `jsdom`) e configuração E2E (`playwright.config.ts`, `e2e/esqueleto-desktop.spec.ts` com `@axe-core/playwright` em 1280 px).

## Arquivos principais
- `apps/web/src/design/tokens.css`, `base.css`, `tema.ts`, `tema.test.tsx`
- `apps/web/src/api/cliente.ts`, `cliente.test.ts`
- `apps/web/src/app/App.tsx`, `apps/web/src/main.tsx`, `apps/web/index.html`
- `apps/web/vite.config.ts`, `vitest.config.ts`, `src/test-setup.ts`, `tsconfig.json`, `package.json`
- `playwright.config.ts`, `e2e/esqueleto-desktop.spec.ts`
- `package.json`, `tsconfig.tools.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`

## Testes
- Build: `pnpm --filter @pinciara/web build` → verde (`dist/` gerado)
- Unitários: 3 passando em `apps/web` (`tema.test.tsx`: 2, `cliente.test.ts`: 1)
- E2E + acessibilidade: `pnpm test:e2e` (`e2e/esqueleto-desktop.spec.ts`) → 1 passando em 1280 px (sem rolagem horizontal, `prefers-color-scheme: dark`, alternador de tema, zero violações sérias/críticas no axe nos dois modos)
- Comandos rodados: `pnpm lint`, `pnpm typecheck`, `pnpm --filter @pinciara/web build`, `pnpm --filter @pinciara/web test`, `pnpm check:float`, `pnpm test:e2e` → todos verdes

## Decisões tomadas nesta etapa
- Não foi incluído `<script>` inline no `index.html` para respeitar a proibição de `unsafe-inline` em CSP (`01` §10.4); a prevenção de flash com preferência do sistema é resolvida puramente em CSS via `@media (prefers-color-scheme: dark)` em `:root:not([data-theme="light"])`.
- Renomeado `usarTema` para `useTema` para atender à regra `rules-of-hooks` do Biome.
- Removido `aria-label` redundante do botão de tema após detecção da violação WCAG 2.5.3 (`label-content-name-mismatch`) pelo `@axe-core/playwright`.

### Modern Web Guidance
- **`dark-mode`**: Mantido `color-scheme: light dark` em `:root` com fallback `@media (prefers-color-scheme: dark)` para adaptar UI nativa e barras de rolagem sem depender de JavaScript ("DO NOT hardcode `color-scheme: light` or `color-scheme: dark` as the root default; the base declaration MUST stay `light dark`").
- **`dark-mode-toggle`**: Implementada reversão para o sistema ao clicar no tema coincidente sem apagar o valor salvo retroativamente em mudanças de `matchMedia` ("Divergence must be checked only at storage time, never retroactively"), com sincronização via evento `storage`.

## Pendências e riscos
- Nenhum bloqueio aberto.

## Fora de escopo (não feito de propósito)
- Componentes completos do design system, barra de navegação com grupos e telas de módulos (fase 10).
