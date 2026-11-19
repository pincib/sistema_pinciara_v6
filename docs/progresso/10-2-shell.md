# Etapa 10.2 — Shell

**Data:** 2026-11-19  
**Estado:** Concluída (`pnpm qualidade` e `pnpm test:e2e` verdes)

## Objetivo
Implementar o shell desktop principal com barra superior fixa, menu filtrado por permissão e módulo ativo, agrupamento automático de excedentes em **Mais**, navegação completa por teclado, busca global `Ctrl+K` com documentos mascarados, sino de avisos, alternador de tema, identificação do usuário/sair e migalhas fora da barra superior.

## Arquivos alterados e criados
- `apps/api/src/nucleo/perfis/permissoes.service.ts`: adicionado `obterMapaPermissoesPerfil` expandindo hierarquia (`gerenciar -> escrever -> ler`) para o frontend.
- `apps/api/src/nucleo/auth/auth.service.ts` e `apps/api/src/nucleo/auth/auth.controller.ts`: exposição de `permissoes` nas respostas de `POST /api/v1/auth/login` e `GET /api/v1/auth/sessao`.
- `apps/web/src/api/cliente.ts`: tipagem de `permissoes` e `trocar_senha` em `RespostaSessao`, helpers `moduloAtivoSessao`, `temPermissaoSessao`, `fazerLogout`, `buscarGlobal`, `obterContadorAvisos`, `listarAvisosResumo` e `marcarTodosAvisosLidos`.
- `apps/web/src/design/base.css`: utilitário `.sr-only` para nomes acessíveis sem conflito WCAG 2.5.3.
- `apps/web/src/shell/navegacao.ts`: catálogo ordenado conforme `03_context.md §3.3`, filtragem por módulo ativo, permissão e perfil `gestor` (`Dashboards`, `Administração`), e particionamento para overflow `"Mais"`.
- `apps/web/src/shell/Migalhas.tsx`: breadcrumbs semânticos renderizados dentro de `<main>`, com separador visual em CSS sem caracteres decorativos.
- `apps/web/src/shell/BuscaGlobalDialog.tsx`: modal `<dialog className="modal-busca">` aberto via `Ctrl+K` / botão Buscar com busca global e exibição de `documentoMascarado`.
- `apps/web/src/shell/SinoAvisos.tsx`: contador de avisos não lidos, painel suspenso com resumo, ação `"Marcar todos lidos"` e link para preferências.
- `apps/web/src/shell/ShellApp.tsx` e `apps/web/src/shell/shell.css`: menubar WAI-ARIA com roving `tabIndex`, setas, `Home`/`End`/`Escape`, devolução de foco ao fechar submenu e ajuste responsivo em `"Mais"`.
- `apps/web/src/app/App.tsx` e `apps/web/src/main.tsx`: importação de `shell.css` e rota `/design/shell` para inspeção visual e E2E.
- `apps/web/src/shell/shell.test.tsx` e `e2e/esqueleto-desktop.spec.ts`: testes unitários e E2E com Playwright + Axe claro/escuro em `1280px`.

## Verificação
- `pnpm --filter @pinciara/web test`: 4 arquivos, 8 testes aprovados.
- `pnpm --filter @pinciara/web build`: concluído em 784ms.
- `pnpm test:e2e`: 3 testes E2E aprovados (zero rolagem horizontal e zero violações serious/critical no Axe em ambos os temas).
- `pnpm qualidade`: saída 0 (`biome check .` em 444 arquivos, `typecheck` em todos os pacotes, `packages/shared` 28 testes, `apps/api` 83 testes, `apps/web` 8 testes, `tools` 7 testes, `check-no-float`).
