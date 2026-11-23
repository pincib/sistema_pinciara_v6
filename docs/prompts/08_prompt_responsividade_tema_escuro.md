# 08 — Prompt de responsividade mobile e tema escuro — Plataforma Pinciara v6

Ajuste o frontend (`apps/web`) para uso fluido em celular/tablet e substitua os tons azulados do tema escuro por cinza grafite neutro.

## 1. Skills e Subagentes recomendados
- **Skills:** leia `modern-web-guidance`, `frontend-design`, `fixing-accessibility` e `ponytail` antes de editar CSS/componentes.
- **Subagentes:**
  - `research`: mapear todos os arquivos de tokens CSS, tema escuro e componentes de layout (`apps/web/src/design/`, `apps/web/src/shell/`).
  - `browser`: validar visualmente no navegador real (`375x812`, `768x1024`, `1440x900`) após o build.

## 2. Regras e restrições
- Altere apenas `apps/web`. Não mexa em `apps/api` nem `packages/shared`.
- Não adicione bibliotecas externas de UI/CSS; use os tokens e CSS já existentes.
- Preserve acessibilidade (foco preso em Drawer/Dialog, `Esc`, contraste WCAG AA >= 4.5:1 no tema escuro) e testes existentes.

## 3. Perguntas ao usuário (antes de começar, se houver dúvida)
- Confirme se algum gráfico/indicador específico usa cores hardcoded azuis que devem virar neutras ou manter cor semântica.
- Confirme se na Grade Mensal mobile prefere cards empilhados por unidade ou por competência.

## 4. Ordem de execução

### Passo 1 — Mapeamento (Subagente `research`)
- Localize todas as definições de cores azuladas do tema escuro (variáveis CSS, classes utilitárias, cores hardcoded em `apps/web/src/`).
- Liste todos os pontos de quebra (`@media`) atuais e componentes sem responsividade (`TabelaDados`, `FormularioGrade`, `KanbanBase`, `KanbanDnd`, Grade Mensal, `Shell`).

### Passo 2 — Tema escuro neutro (cinza grafite, sem azul)
- Substitua fundos e superfícies azuladas por escala neutra Zinc/Grafite:
  - Fundo principal: `#09090b`
  - Superfícies / cards / sidebar: `#18181b`
  - Superfície elevada / hover / inputs: `#27272a`
  - Bordas sutis: `#27272a` / `#3f3f46`
  - Textos: `#fafafa` (primário), `#a1a1aa` (secundário)
- Ajuste cores semânticas (sucesso, alerta, erro) para manter contraste AA sobre `#18181b`.

### Passo 3 — Shell e componentes base (`< 1024px` e `< 768px`)
- **Shell (`apps/web/src/shell/`):** abaixo de `1024px`, recolha a sidebar fixa para drawer/menu hambúrguer no topo; feche ao navegar, clicar fora ou pressionar `Esc`.
- **`TabelaDados.tsx`:** garanta `overflow-x: auto` no container e largura mínima legível sem gerar scroll horizontal na página inteira.
- **`FormularioGrade.tsx`:** empilhe campos em 1 coluna abaixo de `768px`.
- **`Drawer.tsx` e `ConfirmacaoDialog.tsx`:** largura `100%` (com margem segura) em `< 768px`.

### Passo 4 — Telas específicas no mobile (`< 768px`)
- **Kanban (`KanbanBase.tsx` / `KanbanDnd.tsx`):** exiba colunas em lista vertical ou scroll horizontal com snap, garantindo movimentação via `<select>` acessível por toque.
- **Grade Mensal:** adapte para lista/cards agrupados mantendo todas as ações disponíveis.

## 5. Testes e Verificações obrigatórias
1. **Testes unitários/componentes:** atualize/adicione testes em `apps/web/src/design/componentes.test.tsx` (menu mobile, `Esc`, classes/tokens) sem enfraquecer asserções.
2. **Checagens de código:**
   - `pnpm lint`
   - `pnpm typecheck`
   - `pnpm --filter @pinciara/web build`
   - `pnpm test`
   - `pnpm test:e2e`
3. **Verificação visual (Subagente `browser`):**
   - Inicie o dev server, abra em tema escuro nas resoluções `375x812` (celular), `768x1024` (tablet) e `1440x900` (desktop).
   - Confirme ausência de azul escuro no fundo, zero overflow horizontal indesejado e navegação funcional pelo menu mobile.
