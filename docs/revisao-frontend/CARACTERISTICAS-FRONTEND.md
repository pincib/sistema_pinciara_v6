# Características do frontend (fonte de verdade)

> Este arquivo define o que a IA pode afirmar sobre o `apps/web`.
> **Regra:** se uma característica não está aqui, a IA pergunta ao usuário antes de assumir. Não inventa cor, fonte, tamanho, texto de tela, rota ou componente.
> Itens marcados **[verificado]** foram lidos no código em 2026-11-23. Itens marcados **[decidir]** ainda precisam de resposta do usuário.

---

## 1. Plataforma e escopo

- Desktop, 1280 px ou mais. **[verificado]** em `06` §2 e `08`; mobile fora do escopo. **[decidir]** se mobile entra em rodada futura.
- Temas: claro (padrão) e escuro, por `prefers-color-scheme` ou `data-theme`. **[verificado]** `apps/web/src/design/tokens.css`.
- Idioma da interface: português do Brasil. **[verificado]**.
- Stack: React 19, Vite 8, `react-router` 8, `motion`, `recharts`, `@tiptap`, `@dnd-kit`, `lucide-react`. **[verificado]** `apps/web/package.json`.

## 2. Cores (tokens)

Fonte: `apps/web/src/design/tokens.css`. Não alterar valor sem decisão do usuário.

| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `--bg` | `#ffffff` | `#001233` | fundo da página |
| `--surface` | `#ffffff` | `#001845` | cartões e painéis |
| `--surface-2` | `#eef3f8` | `#0b2350` | faixas e áreas secundárias |
| `--text` | `#001233` | `#caf0f8` | texto principal |
| `--muted` | `#5c677d` | `#979dac` | texto secundário |
| `--primary` | `#0466c8` | `#48cae4` | ação principal |
| `--accent` / `--focus` | `#0096c7` | `#0096c7` / `#48cae4` | foco e destaque |
| `--ok` / `--warn` / `--danger` | `#36701b` / `#a3480a` / `#b3261e` | `#8fd46b` / `#ff8a3d` / `#ff6b5e` | estado |
| `--nav-bg` | `#002855` | (igual) | barra de navegação |

- Raio: `--radius: 8px` **[verificado]**. Algumas regras usam `6px` em `base.css`. **[decidir]** qual vale.
- Borda: 1 px. **[verificado]** em `03` §3.5.
- Sombra: evitar. **[verificado]** `RELATORIO-REFINO.md` removeu sombras pesadas.

## 3. Tipografia

- Fonte: Inter, local. Fallback: `system-ui`, `-apple-system`, `Segoe UI`, `sans-serif`. **[verificado]** `base.css:15`.
- Fonte monoespaçada: `ui-monospace`, `SFMono-Regular`, `Menlo`. **[verificado]** `nucleo.css`, `shell.css`.
- Tamanhos em uso no código: 13, 14, 16 e 18 px. **[verificado]** `base.css`.
- Escala oficial (`03` §3.5): corpo 14 px, tabela 13 px, título de página 18 px, título de seção 14 px. **[decidir]** se 16 px é permitido ou deve sair.

## 4. Espaçamento e layout

- Múltiplos de 4 px. **[verificado]** `03` §3.5.
- Altura da barra de navegação: `--nav-h: 52px`. **[verificado]**.
- Tipos de tela: lista, ficha, formulário, drawer, kanban, dashboard. **[verificado]** `03` §3.4.
- Componentes existentes em `apps/web/src/design/componentes/`: `PaginaLista`, `TabelaDados`, `Drawer`, `KanbanBase`, `KanbanDnd`, `FormularioGrade`, `CartaoKpi`, `BarraAbas`, `ConfirmacaoDialog`, `Toast`, `EstadosEFaixas`, `SeloStatus`, `Botao`, `Arvore`, `ComoFunciona`. **[verificado]**. Reusar antes de criar.

## 5. Ícones e imagens

- Ícones: `lucide-react`, locais. **[verificado]**.
- Sem emoji nem símbolo decorativo. **[verificado]** `03` §3.4.
- Sem CDN. **[verificado]** `06` §2.

## 6. Texto da interface

- Tom: específico, consistente e enxuto. Sem propaganda, sem "Bem-vindo", sem travessão longo (`—`) em texto de tela. **[verificado]** `06`.
- Estados vazios com orientação e ação quando houver. **[verificado]** `RELATORIO-REFINO.md`.
- Regra de negócio escrita na tela não muda de significado. Exemplos em `06` §2: multa de 2 %, juros de 1 % ao mês pro rata, SLA de 1 hora. **[verificado]**.
- Termos oficiais e glossário: `docs/v6/03_context.md` §11. **[decidir]** se a IA deve seguir o glossário mesmo quando o código usar outro nome.

## 7. Acessibilidade

- Contraste de texto: mínimo 4,5:1. **[verificado]** `08` §2.
- Foco visível pelo teclado. **[verificado]** `--focus`.
- Testes Axe em todas as rotas, claro e escuro. **[verificado]** `e2e/acessibilidade-rotas.spec.ts`.

## 8. Proibido

- Alterar tokens sem decisão do usuário. **[decidir]** (ver Q5 da rodada: "aceitar mudança").
- Instalar dependência nova. **[verificado]** Q7.
- Mudar contrato HTTP, rota, campo ou código de erro. **[verificado]** `06` §2.
- Editar `apps/api`, `packages/shared`, migrações, `docs/v6/`, `docs/pendencias.md`. **[verificado]**.
- Criar tela ou remover tela sem pedido. **[verificado]** `06` §2.

## 9. O que a IA deve perguntar, não assumir

- Qualquer cor fora de `tokens.css`.
- Qualquer fonte ou tamanho fora da escala de §3.
- Qualquer texto de regra de negócio.
- Qualquer item marcado **[decidir]** enquanto não houver resposta.

---

## Decisões do usuário (respondidas)

1. Mobile: **fora do escopo**. Só desktop. (§1)
2. Raio: **8 px** (`--radius`). Regras com `6px` em `base.css` devem ir para 8 px. (§2)
3. Fonte: **16 px permitido** na escala, além de 13, 14 e 18. (§3)
4. Glossário: **não seguir à risca**. Os nomes do código continuam valendo quando divergirem do `03` §11. (§6)
5. Tokens: **podem mudar** nesta rodada, se o usuário pedir. (§8, Q5 respondida como "aceitar mudança")
