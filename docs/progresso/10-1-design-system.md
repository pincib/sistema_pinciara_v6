# Etapa 10.1 — Design System (`DESIGN §5` e `/design`)

## Entrega Realizada
- Estendidos os tokens em `apps/web/src/design/tokens.css` (incluindo `--on-danger` para contraste AA nos botões destrutivos em modo claro e escuro) e criado `apps/web/src/design/design-system.css` importado em `apps/web/src/main.tsx`.
- Implementados os componentes base em `apps/web/src/design/componentes/` e reexportados em `apps/web/src/design/index.ts`:
  - `Botao.tsx` (`primario`, `secundario`, `perigo`, `fantasma`; texto obrigatório e ícones `lucide-react` locais).
  - `SeloStatus.tsx` (cor + ícone Lucide + texto para `ok`, `aviso`, `erro`, `info`, `neutro`).
  - `CartaoKpi.tsx` (valor em `.num` `tabular-nums`, variação com seta Lucide + texto).
  - `TabelaDados.tsx` (`.data-table` semântica com `<caption>`, `<th scope="col">`, alinhamento numérico à direita, seleção múltipla e rodapé de totais).
  - `PaginaLista.tsx` (título à esquerda, filtro ativo, busca em `<search>`, ações à direita com principal por último, faixa de pendências, KPIs e barra de lote).
  - `Drawer.tsx` (`440 px` usando `<dialog className="drawer-440">` com `showModal()` e retorno de foco ao gatilho).
  - `ConfirmacaoDialog.tsx` (modal destrutiva com nome do objeto, lista de dependências e foco inicial seguro em `Cancelar`).
  - `KanbanBase.tsx` (colunas roláveis com arrastar e seletor `<select>` alternativo por cartão operável por teclado).
  - `Arvore.tsx` (`role="tree"`, expansão por clique e setas `ArrowRight` / `ArrowLeft` / `Enter` / `Space`).
  - `FormularioGrade.tsx` (`FormGrade` com índice lateral opcional e barra fixa, `FormSecao` em 1–4 colunas e `CampoForm` com `*` obrigatório, `aria-describedby` e `aria-invalid`).
  - `EstadosEFaixas.tsx` (`FaixaDesligado`, `FaixaPendencia` e `EstadoTela` cobrindo `carregando`, `vazio`, `erro` e `sem_permissao`).
  - `Toast.tsx` (`ProvedorToast` + `useToast` com `popover="manual"`, timer de 5s pausado por foco/hover e região `<output aria-live="polite">`).
- Criada rota vitrine `/design` (`VitrineDesignPage.tsx`) em `apps/web/src/app/App.tsx` demonstrando todos os componentes nos temas claro e escuro.
- Adicionados testes de componente e varredura anti-emoji/anti-símbolo decorativo em `apps/web/src/design/componentes.test.tsx`, além de cobertura E2E + `@axe-core/playwright` em `e2e/esqueleto-desktop.spec.ts` para `/design` nos dois modos a `1280 px`.

## Verificação
- `pnpm --filter @pinciara/web build` compilou sem erros.
- `pnpm test:e2e` passou (`2` testes em `/`, `/design` claro e escuro sem violações sérias ou críticas no axe e sem rolagem horizontal).
- `pnpm qualidade` aprovado com código `0`: `biome check .` (`437` arquivos), `typecheck`, `123` testes passando (`packages/shared` `28`, `apps/api` `83`, `apps/web` `5`, `tools` `7`) e `check-no-float` sem violações.
