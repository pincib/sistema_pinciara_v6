# Auditoria do redesign visual (prompt 15)

Somente leitura. Baseline `53290cd`. Redesign em 3 commits na `main`: `eb477ea`, `a77dc48`, `f499106`. Data: 2026-11-25.

## 1. Veredito

**Aprovado com ressalvas.** Escopo limpo (só `apps/web`), typecheck, 62 testes e build passam, contraste AA sem reprovação nos dois temas.
Ressalvas: telas com dados não vistas (banco de dev vazio), há 1 flash de tema possível (pré-existente), tokens escuros duplicados e testes novos fracos em foco/teclado de tabela/modal.

## 2. Resumo numérico

- 14 arquivos alterados, +1178 / -509. `git diff 53290cd --stat`:
  `design-system.css` (+209), `tokens.css` (+85), `base.css` (+52), `shell.css` (+331), `ShellApp.tsx` (652 linhas mexidas), `shell.test.tsx`, `redesign.test.tsx` (novo, 233), `VitrineDesignPage.tsx` (+26), `navegacao.ts` (-15), `App.tsx`, `main.tsx`, `package.json`, `pnpm-lock.yaml`, `docs/v6` (submódulo, ignorado).
- Achados: Crítico 0, Alto 0, Médio 3, Baixo 7 (B1-B7, ver seções 3 e 8).

## 3. Achados

| ID | Eixo | Arquivo:linha | Problema | Reprodução | Correção |
|----|------|---------------|----------|------------|----------|
| M1 | Temas | `apps/web/src/design/tema.ts:42-56` (efeito em `useTema`, aplicado só quando `ShellApp` monta) | `data-theme` só é aplicado após o React montar. Usuário com escolha salva contrária ao sistema vê flash do tema errado. Telas fora do shell (login) idem. Pré-existente, mas o redesign aumenta a diferença visual claro/escuro. | Sistema claro + escolha salva `dark`, recarregar com cache vazio. | Script inline em `index.html` que lê `localStorage` e seta `data-theme` antes do paint. |
| M2 | Design system | `tokens.css:107-166` e `:168-228` | Bloco escuro duplicado inteiro (media query + `[data-theme="dark"]`), ~60 linhas idênticas. Risco de divergência em edição futura. O teste `redesign.test.tsx:112` mitiga ao comparar os dois. | Alterar `--primary` num bloco e não no outro. | Gerar um dos blocos a partir do outro, ou aceitar e manter o teste de paridade. |
| M3 | Testes | `shell.test.tsx` (teste do menu) | Teclado do menu foi trocado de ArrowRight/ArrowLeft para ArrowDown/ArrowRight (menu vertical): mudança necessária, mas não há teste de foco visível, de `Esc` na gaveta móvel, nem de foco preso/retornado no `Drawer` e modal. | — | Adicionar teste de foco para `Drawer`/`Modal`. |
| B1 | A11y | `ShellApp.tsx:384-385` | Botão de tema usa `aria-pressed` e muda o rótulo ("Alternar tema escuro/claro"). Leitor de tela anuncia estado duplicado e ambíguo. | Leitor de tela no botão. | Rótulo fixo "Tema escuro" com `aria-pressed`. |
| B2 | A11y | `ShellApp.tsx:361-363` | Botão do menu móvel tem `aria-expanded` mas sem `aria-controls`. | — | Apontar `aria-controls` para o id do `Drawer`. |
| B3 | Design system | `shell.css`, `design-system.css` | px soltos fora da escala `--sp-*` (`gap: 2px`, `font-size: 12/13/14px`, `width: 32px`, `min-width: 200px`). Escala de fonte não é tokenizada. | `grep -nE '[0-9]+px' shell.css`. | Criar `--fs-*` e usar `--sp-1` onde couber. |
| B4 | Performance | `main.tsx:1-4` | 4 pesos de fonte (400/500/600/700) com subsets latin, latin-ext e vietnamese: 12 arquivos woff2. Navegador só baixa subsets usados (unicode-range), então custo real ~4 arquivos latin (~48 kB). Sem `preload`. | `ls dist/assets/*.woff2`. | Avaliar cortar 500 ou 600; preload do 400 latin. Opcional. |

Correto, sem achado: nenhuma cor literal fora de `tokens.css` (0 ocorrências), `!important` só em `base.css:65-71` dentro de `prefers-reduced-motion` com justificativa, nenhum `outline: none/0`, nenhum `dangerouslySetInnerHTML`, nenhum `console.log`/`TODO`/`FIXME` novo, z-index todos via `--z-*` exceto `design-system.css:449` (`1`) e `:868` (`2`), locais e inofensivos. Imports CSS e arquivos CSS batem (6 arquivos, 6 imports).

## 4. Contraste (WCAG AA)

Script próprio sobre `tokens.css`, 33 pares x 2 temas = 66 medições (texto 4.5, componente/borda/foco/série 3.0): `text/muted/primary/ok/warn/danger/info` sobre `bg/surface/surface-2/*-soft`, `on-primary`, `on-danger`, navegação (`nav-fg`, `nav-muted`, `nav-on-active`), `border-controle`, `focus`, `s1..s5`, `accent`.

**Pares reprovados: nenhum.** Não cobertos: placeholder, hover/disabled computados em CSS, `--heat-*` (escala sequencial, sem texto direto), pares com `rgba`.

## 5. Bundle (baseline x atual, ambos `vite build` reais)

Baseline `53290cd` buildado em worktree temporária (removida); atual em `main`.

| Artefato | Antes | Depois | Delta |
|----------|-------|--------|-------|
| CSS principal | 26,81 kB (gzip 5,83) | 54,79 kB (gzip 17,44) | +27,98 kB (+11,6 kB gzip) |
| JS de entrada | 323,67 kB (gzip 95,87) | 323,83 kB (gzip 96,09) | +0,16 kB |
| woff2 (fontes) | 0 (fonte do sistema) | 12 arquivos, 109 kB no total; só os subsets usados são baixados (~4 arquivos latin, ~49 kB) | +~49 kB por carga fria |

Leitura: o JS não mudou. O CSS dobrou. Parte (~10 kB gzip) é o `@font-face` dos 4 pesos x 3 subsets embutido no CSS principal. Nada preocupante para app interno, mas o corte de pesos/subsets (B4) reduz tanto o CSS quanto a fonte.

## 6. Testes

```
pnpm --filter web typecheck  -> tsc --noEmit, sem erros
pnpm --filter web test       -> Test Files 19 passed (19), Tests 62 passed (62)
pnpm --filter web build      -> built in 1.29s
```

Testes alterados: `shell.test.tsx` (remoção de `maxItensDiretos`/"Mais", setas ajustadas para menu vertical, asserts de `Esc` reforçados, novo teste de sidebar). Mudança necessária, nenhuma asserção enfraquecida. Novo: `redesign.test.tsx` (233 linhas: paridade de tokens claro/escuro, contraste via tokens).
Lacunas: foco visível, `Drawer`/modal (foco preso), kanban por teclado, telas de módulos sem teste de renderização do redesign.

## 7. Fora do escopo detectado

- `apps/api`, `packages/shared`: **zero mudança** (nenhum arquivo no diff).
- `navegacao.ts`: removido `particionarMenuOverflow` (menu "Mais" some com a sidebar). Sem outro uso (`grep`: 0 referências). Prop `maxItensDiretos` removida do `ShellApp`, 0 usos restantes.
- `App.tsx`: texto "barra superior" para "barra lateral" em prévia. Só texto de apresentação.
- Filtro por perfil/módulo (`filtrarItensMenu`) intocado.
- `docs/v6`: submódulo com mudança pendente antiga, ignorado.
- Dependência nova: apenas `@fontsource/plus-jakarta-sans@5.3.0` (permitido).

## 8. Evidência visual e verificações no navegador (rodada 2)

Ambiente: `vite` próprio na porta 5199 (as portas 5173/3001 estavam ocupadas por redirecionamento do Docker, não pelo app). Rotas sem login: `/design` (vitrine) e `/design/shell`. Telas autenticadas **não** foram abertas.

| Verificação | Resultado |
|-------------|-----------|
| Fonte | `Plus Jakarta Sans` 400/500/600/700 carregadas (`document.fonts`), local, sem CDN |
| Overflow horizontal em 1280, 1440, 1920, 768 e 375 | nenhum (`scrollWidth` <= `innerWidth`) |
| Sidebar expandida e recolhida (1440), persistência em `localStorage` | ok; claro e escuro |
| <= 1024 px: sidebar some, botão de menu aparece (768 e 375) | ok |
| Vitrine `/design` em 1440, claro e escuro | renderiza; 0 botões sem nome, 0 campos sem label, 0 `th` sem `scope` |
| Contraste real (varredura de todos os textos visíveis contra o fundo renderizado, `/design`) | **0 reprovações**, claro e escuro, também com modal aberto |
| Modal (`<dialog>` nativo): foco entra em "Cancelar", Tab circula dentro, Esc fecha | ok |
| Retorno do foco ao fechar com Esc | **inconsistente**: numa tentativa foi para o início da página, noutra para o gatilho (achado B5) |

Novos achados desta rodada:

| ID | Eixo | Onde | Problema | Correção |
|----|------|------|----------|----------|
| B5 | A11y | modal da vitrine (`dialog`) | Foco nem sempre volta ao botão que abriu o modal ao fechar com Esc. | Guardar o gatilho e chamar `.focus()` no `close`. Confirmar com teste. |
| B6 | Design | `ShellApp.tsx` cabeçalho da sidebar, 1440 | "Plataforma Pinciara v6" quebra em 2 linhas ao lado do botão de recolher. | `white-space: nowrap` + ellipsis, ou nome curto. |
| B1 (confirmado) | A11y | botão de tema | No escuro o rótulo lido é "Alternar tema escuro" (ação oposta ao estado), com `aria-pressed`. Ambíguo. | Rótulo fixo "Tema escuro". |

Observação: ao alternar o tema, o fundo anima por transição; medir contraste imediatamente depois dá falso positivo (apareceu 1x, sumiu após 2 s). Não é defeito.

**Segurança** (`security-review` não rodou: a skill exige `origin/HEAD`, que este repositório não tem; fiz a revisão manual do diff contra `53290cd`): sem `innerHTML`/`dangerouslySetInnerHTML`, `eval`, URL externa, `window.open` ou `target=_blank`; `style` inline só com `var(--token)` estático e `margin`; `localStorage` guarda apenas `"0"/"1"`; a fonte vem do pacote local. Sem achado.

### Rodada 3: telas autenticadas (API real + banco local `pinciara_dev`)

Usuário de teste `gestor` criado no banco **local** (docker, porta 5436), id 3. API própria na 3187 e vite na 5197 (parados ao fim). Não usei o banco Supabase do `.env` nem a conta `bernardo@`.

Varredura automática em **18 rotas x 2 temas** (claro e escuro): `/`, `/cadastros/{pessoas,imoveis,imoveis/novo,pessoas/nova,edificios,placas,pendentes,importacao}`, `/comercial`, `/contratos`, `/financeiro`, `/operacoes`, `/produtividade`, `/negocios`, `/dashboards`, `/admin`, `/ajuda`. Para cada uma: contraste de todo texto visível contra o fundo renderizado, overflow horizontal da página, botões sem nome, campos sem label, `th` sem `scope`, página em branco.

**Resultado: 0 reprovações em todas as 36 combinações.** Nenhuma tela quebrada, sem overflow de página, sem controle sem nome.

Capturas inspecionadas (claro): início, comercial, produtividade, pessoas. Início em escuro. Estados vazios (pessoas, produtividade) estão consistentes.

| ID | Eixo | Onde | Problema | Correção |
|----|------|------|----------|----------|
| B7 | Design | `/comercial`, funil | 7 colunas de 220 px = 1636 px dentro de 1145 px úteis: o quadro rola na horizontal (contido, sem overflow de página). "Negociação" fica cortada no primeiro olhar; o commit `f499106` ("colunas preenchem a largura") só vale com menos colunas. | Reduzir `min-width` da coluna para ~150-160 px ou aceitar o scroll e indicar visualmente. |

Erro de método corrigido no caminho: a 1ª tentativa de login bateu num servidor falso que já ocupava a porta 3099 (resposta `{"dados":[]}`, usuário "Maria Gestora") e fez `/negocios` quebrar. Isso **não é achado** do redesign; foi descartado e refeito contra a API real.

**Ainda não verificado**
- Telas com **dados**: o banco de dev está vazio, então tabelas preenchidas, kanban com cartões, gráficos com séries e estados de erro reais não foram vistos (só vazio e carregado).
- Arrastar do kanban, zoom 200%, CLS medido, hover/disabled/placeholder.
- Skill `impeccable` não foi executada como audit formal.
- Quem abriu 5173/3001/3099 antes (processo Docker/WSL e um servidor falso na 3099) não é meu e continua rodando.

## 9. Plano de correção (lotes)

1. `fix(web): aplica tema antes do primeiro paint` (M1).
2. `test(web): foco e teclado em Drawer, modal e menu móvel` (M3), mais `aria-controls` no menu móvel (B2) e rótulo fixo no botão de tema (B1).
3. `refactor(web): tokeniza escala de fonte e remove duplicação do bloco escuro` (M2, B3).
4. `chore(web): reduz pesos de fonte e preload` (B4), opcional.
5. Coletar evidência visual (seção 8) antes de fechar o redesign.

Aguardando autorização para qualquer correção.
