# 10 — Prompt de otimização total e performance — Plataforma Pinciara v6

Otimize a performance de ponta a ponta em `apps/api` e `apps/web` sem alterar regras de negócio, migrações de banco nem contratos de API.

## 1. Skills e Subagentes recomendados
- **Skills:** leia `vercel-react-best-practices`, `web-perf`, `investigate-first` e `ponytail`.
- **Subagentes:**
  - `research`: identificar queries N+1, `SELECT *`, rotas pesadas na API e chunks grandes / re-renders no `apps/web`.
  - `browser`: medir carregamento inicial e interação em listagens após otimização.

## 2. Regras e restrições
- **Não crie nem altere migrações de banco de dados.** Otimize apenas queries, código da API e frontend.
- Não adicione infraestrutura externa (Redis, filas externas) se não existir no projeto.
- Preserve 100% do comportamento funcional e dos testes existentes.

## 3. Perguntas ao usuário (antes de começar, se houver dúvida)
- Há alguma tela ou relatório específico que hoje está visivelmente lento para priorizar na medição?
- Em listagens muito grandes, prefere paginação tradicional por página ou scroll infinito/virtualização?

## 4. Ordem de execução

### Passo 1 — Linha de base (antes de editar)
- Rode `pnpm --filter @pinciara/web build` e registre o tamanho atual dos chunks JS/CSS.
- Com o subagente `research`, mapeie:
  - Loops com queries dentro (N+1) e `SELECT *` em `apps/api`.
  - Rotas síncronas/pesadas (geração de PDF, CSV/XLSX, dashboards).
  - Imports estáticos de módulos pesados no `apps/web` e componentes de tabela/formulário com re-renders excessivos.

### Passo 2 — Backend e Queries (`apps/api`)
- Elimine N+1 substituindo por joins, `IN (...)` ou agregações em lote.
- Substitua `SELECT *` por projeções explícitas em listagens e garanta paginação/limites consistentes.
- Otimize exportações/PDFs/dashboards para reduzir round-trips ao banco e evitar bloqueio do event loop.
- Garanta compressão HTTP (gzip/brotli) e remova campos redundantes de payloads de lista.

### Passo 3 — Frontend (`apps/web`)
- Aplique `React.lazy` + `Suspense` nas rotas/módulos pesados (dashboards, financeiro, PDFs, kanban) para reduzir o bundle inicial.
- Estabilize props/callbacks/seletores em tabelas, filtros e formulários onde houver re-render desnecessário.
- Aplique debounce em campos de busca/filtro e carregamento sob demanda em abas/drawers.

## 5. Testes e Verificações obrigatórias
1. **Comparativo de build:** rode `pnpm --filter @pinciara/web build` e apresente tabela antes vs. depois dos chunks principais.
2. **Checagens de código:**
   - `pnpm lint`
   - `pnpm typecheck`
   - `pnpm build`
   - `pnpm test`
   - `pnpm test:e2e`
3. **Verificação no navegador (Subagente `browser`):** confirme que lazy loading, filtros com debounce e listagens paginadas funcionam sem erros no console.
