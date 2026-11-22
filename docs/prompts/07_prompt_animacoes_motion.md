# 07 — Prompt de animações com Motion — Plataforma Pinciara v6

Implemente microinterações funcionais no frontend (`apps/web`) usando a biblioteca **Motion** (`motion`, importando de `motion/react`).

## 1. Regras e restrições
- Instale apenas `motion` em `apps/web` (`pnpm --filter @pinciara/web add motion`). Não altere `apps/api` nem `packages/shared`.
- Envolva a raiz da aplicação (`App.tsx`) com `<MotionConfig reducedMotion="user">` para respeitar `prefers-reduced-motion`.
- **Estilo ERP:** animações curtas (120 ms a 200 ms), easing suave (`easeOut`), sem bounce, sem escala em hover de botões/cards, sem stagger em tabelas/listas.
- Não quebre acessibilidade (foco preso em Drawer/Dialog, `Esc`, leitores de tela) nem os testes existentes.

## 2. Escopo exato de componentes (`apps/web/src/design/componentes/`)
Aplique animações apenas nos componentes abaixo:
1. **`Drawer.tsx`**: use `AnimatePresence` para animar entrada/saída do painel lateral (deslize horizontal + opacidade) e fade do backdrop.
2. **`ConfirmacaoDialog.tsx`**: use `AnimatePresence` para fade do backdrop e entrada/saída sutil do modal (`opacity` + `scale` de `0.97` para `1`).
3. **`Toast.tsx`**: use `AnimatePresence` + `layout` para entrada/saída dos avisos e reposicionamento suave da pilha.
4. **`BarraAbas.tsx`**: use `layoutId` no indicador da aba ativa para transição suave entre abas.
5. **`Arvore.tsx` e `ComoFunciona.tsx`**: anime abertura/fechamento de conteúdo expansível (`opacity` + `height: auto`).
6. **`KanbanBase.tsx`**: adicione `layout` sutil nos cartões apenas para movimentação via `<select>` (não mexa em `KanbanDnd.tsx` para não conflitar com `@dnd-kit/core`).

**Não anime:** `TabelaDados.tsx`, `Botao.tsx`, `CartaoKpi.tsx`, `SeloStatus.tsx`, `FormularioGrade.tsx`, `PaginaLista.tsx`.

## 3. Validação obrigatória
Após implementar:
1. Atualize/adicione testes unitários em `apps/web/src/design/componentes.test.tsx` se necessário (sem enfraquecer asserções).
2. Rode e garanta que passem:
   - `pnpm lint`
   - `pnpm typecheck`
   - `pnpm --filter @pinciara/web build`
   - `pnpm test`
   - `pnpm test:e2e`
