# Etapa 11.1 — E2E dos fluxos críticos

## Escopo entregue

- **Servidor E2E isolado contra PostgreSQL real:** [e2e-servidor.ts](file:///c:/Users/berna/Desktop/plataforma_pinciara_v6/apps/api/test/e2e-servidor.ts) recria o esquema `public` de `pinciara_test`, aplica as migrações até a última versão, cria o primeiro gestor sintético via `criarPrimeiroGestor` e sobe a aplicação NestJS real na porta configurada (`E2E_PORTA_API`, padrão `3011`).
- **Configuração Playwright dedicada:** [playwright.reais.config.ts](file:///c:/Users/berna/Desktop/plataforma_pinciara_v6/playwright.reais.config.ts) executa em fila (`workers: 1`, `fullyParallel: false`, sem concorrência com Vitest da API) subindo backend real (`127.0.0.1:3011/api/v1/health`) e `vite preview --strictPort --host 127.0.0.1 --port 4174` com proxy `/api` configurado em [vite.config.ts](file:///c:/Users/berna/Desktop/plataforma_pinciara_v6/apps/web/vite.config.ts).
- **Script raiz:** `"test:e2e:reais"` adicionado em [package.json](file:///c:/Users/berna/Desktop/plataforma_pinciara_v6/package.json).
- **Correções reais reveladas pelo fluxo ponta a ponta:**
  - [KanbanTarefasTab.tsx](file:///c:/Users/berna/Desktop/plataforma_pinciara_v6/apps/web/src/produtividade/tabs/KanbanTarefasTab.tsx): `criarQuadroPadrao()` agora cria as 3 colunas padrão (`A fazer`, `Em andamento`, `Concluído`) via API quando o quadro nasce sem colunas.
  - [ComercialPage.tsx](file:///c:/Users/berna/Desktop/plataforma_pinciara_v6/apps/web/src/comercial/ComercialPage.tsx): seletor opcional `Corretor responsável` adicionado ao formulário de `Novo lead` (montado condicionalmente com `{drawerNovo ? (...) : null}` para não poluir DOM quando fechado).
- **Suíte E2E real:** [fluxos-criticos.spec.ts](file:///c:/Users/berna/Desktop/plataforma_pinciara_v6/e2e-reais/fluxos-criticos.spec.ts) cobre sequencialmente todos os fluxos contra backend e banco reais:
  1. Login com `gestor.e2e@pinciara.local`.
  2. Cadastro de imóvel com proprietário inline (`100%` de cota, `AP00001`).
  3. Cadastro de inquilino e corretor, criação e ativação de contrato `CT00001`, geração de cobrança, baixa com cálculo do backend, autorização/transferência de repasse e simulação/fechamento da competência.
  4. Criação de lead no funil Comercial, avanço completo até `ganho` e verificação em `/cadastros/pendentes`.
  5. Criação de quadro e tarefa em `/produtividade` e movimentação entre colunas no Kanban.
  6. Alternância para tema escuro, ausência de rolagem horizontal em `1280 px` e auditoria `axe-core` sem violações críticas/sérias.

## Verificação executada

| Comando | Resultado | Escopo |
|---|---|---|
| `pnpm test:e2e` | `15 passed` (`28.1s`) | E2E desktop mocked (`playwright.config.ts`) |
| `pnpm qualidade` | `exit 0` (`biome check` 542 arquivos, `typecheck`, Vitest `shared` 28 + `api` 83 + `web` 42 + `tools` 7, `check:float` 0 violações) | Todo o monorepo |
| `pnpm test:e2e:reais` | `1 passed` (`9.0s` / `24.7s` total c/ boot DB + servers) | Fluxos críticos reais com PostgreSQL `pinciara_test` |
