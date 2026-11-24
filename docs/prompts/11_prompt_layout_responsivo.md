# 11 — Prompt: acabamento visual e responsividade (telefone)

> Cole numa sessão do Claude Code, na raiz do repositório. Escopo: `apps/web`. Sem mudança de API, rota ou regra de negócio.
> Este prompt SUBSTITUI a regra "desktop 1280 px ou mais" do prompt 08: agora o alvo é 360 a 1920 px, claro e escuro.

## Problemas vistos nas telas (evidência)

1. **Comercial, Funil (Kanban):** etiqueta "cumprido/pendente" sobrepõe o título do card ("Interessado Lead 197"); coluna "Negociação" corta o select e o texto; o ícone de arrastar divide a linha com o título; cada card repete `<select>` + botão "Ficha do lead" (peso visual alto); 2 barras de rolagem (horizontal e vertical por coluna).
2. **Imóveis:** `<select>` nativos sem estilo (setas e bordas do sistema); lista aberta do select com cinza do sistema; botões "Exportar CSV/XLSX/PDF" com 3 estilos diferentes entre si e do "Novo imóvel"; coluna "Pretensão" em texto cru ("locacao"); campo de busca truncado ("Código, código antigo, rua"); tabela larga sem plano para telefone.
3. **Produtividade, Agenda:** botões "Detalhes" e "Excluir" estouram o card e passam da coluna (Ter/Qui/Sáb); "Excluir" vermelho sólido pesado e sempre visível; título do compromisso cortado; barra de navegação (Hoje, setas, Semana/Mês/Dia, data) sem agrupamento; semana de 7 colunas inutilizável no telefone.
4. **Geral:** botões sem sistema único (tamanhos, raios e pesos variam); `select`, `input` e `checkbox` nativos fora do tema.

## Regras o tempo todo

- Português do Brasil, sem travessão longo em texto de interface.
- Só tokens existentes em `apps/web/src/design/tokens.css`. Token novo só se faltar (espaçamento, raio, alvo de toque) e com aviso.
- Reusar `design/componentes/` (`Botao`, `SeloStatus`, `TabelaDados`, `PaginaLista`, `KanbanBase`, `Drawer`, `ConfirmacaoDialog`). Nada de componente novo se uma classe resolve.
- Sem dependência nova, sem CDN. Ícones Lucide locais.
- Não alterar `apps/api`, `packages/shared`, contratos HTTP, textos de regra.
- Mudança mínima por etapa; commit por etapa; testes verdes antes de seguir.
- Fonte de verdade das características: `docs/revisao-frontend/CARACTERISTICAS-FRONTEND.md`. Dúvida: perguntar.

## Skills e quando usar

| Skill | Etapa | Para quê |
|---|---|---|
| `impeccable` (critique, audit, polish, adapt) | 1, 3, 4, 5, 6 | Achados com severidade; polimento; adaptação mobile |
| `design-taste-frontend` | 2, 3, 4 | Hierarquia, ritmo, consistência dentro dos tokens |
| `motion-design` | 5 | Transições de drawer/menu, 150 a 250 ms, respeitar `prefers-reduced-motion` |
| `web-perf` | 7 | Core Web Vitals e CLS antes/depois |
| `security-and-hardening` | 7 | Só se tocar em HTML injetado, URL ou storage |
| `ponytail-review` | 8 | Revisão do diff antes do commit final |
| `verify-and-stop` | 8 | Provar os critérios de aceite sem expandir escopo |

## Etapas

### 0. Linha de base (sem editar código)

- Subir o app (`pnpm dev`) e capturar com Playwright, em 360, 768 e 1280 px, claro e escuro: Comercial/Funil, Imóveis, Produtividade (Kanban, Agenda, Notas, Tabelas), Placas, Dashboards, Início. Salvar em `docs/revisao-frontend/layout-antes/`.
- Rodar `pnpm --filter web test` e `pnpm typecheck` e anotar o estado.
- Teste: nenhum novo; o objetivo é ter o "antes" e provar que a base está verde.

### 1. Auditoria (sem editar código)

- Skill `impeccable` (audit + critique) nas telas capturadas. Listar sobreposições, cortes, alvos de toque < 44 px, texto < 14 px, contraste < 4.5:1.
- Entrega: `docs/revisao-frontend/LAYOUT-ACHADOS.md`, ordenado por severidade, cada item com tela, arquivo e causa.
- Teste: script Playwright de detecção (reaproveitar `@axe-core/playwright`) rodando nas telas em 360 px: falha se houver rolagem horizontal da página (`scrollWidth > innerWidth`) ou elemento cortado. Salvar como `e2e/layout-responsivo.spec.ts`. Deve **falhar** agora (vermelho de referência).

### 2. Sistema de botões e controles (base)

- Arquivos: `apps/web/src/design/design-system.css`, `design/componentes/Botao.tsx`.
- Definir 4 variantes únicas: primário, secundário (contorno), terciário (texto/ícone), perigo (contorno vermelho; sólido só dentro do `ConfirmacaoDialog`). 3 tamanhos (pequeno, médio, grande); alvo de toque ≥ 44 px no telefone (`@media (pointer: coarse)` ou `max-width: 640px`). Estados: foco visível, hover, desabilitado, carregando.
- `select`, `input`, `checkbox`: estilizar com `appearance: none` + seta própria (Lucide), mesma altura e raio dos botões, foco igual.
- Trocar botões soltos pelas variantes (Exportar CSV/XLSX/PDF viram um grupo secundário; "Novo ..." primário).
- Skills: `design-taste-frontend`, `impeccable` (polish).
- Testes: `apps/web/src/design/componentes.test.tsx` (variantes, `disabled`, `aria-busy`); `VitrineDesignPage.tsx` atualizada com todas as variantes e estados, conferida visualmente em claro/escuro; axe sem violação de contraste.

### 3. Comercial, Funil (Kanban)

- Arquivos: `apps/web/src/comercial/` (card e coluna), `design/componentes/KanbanBase.tsx`.
- Card: linha 1 = título (quebra permitida, `min-width: 0`); selo de prazo em linha própria abaixo do título, não ao lado; alça de arrastar fixa à esquerda com largura própria; remover o `<select>` de cada card, mover a mudança de etapa para menu "⋯" ou para o arrastar (manter alternativa por teclado e para toque); "Ficha do lead" vira o clique no card inteiro.
- Coluna: largura fixa `min(85vw, 320px)` com `scroll-snap-x`; uma só rolagem vertical (a da página), cabeçalho da coluna `sticky`.
- Telefone: uma coluna por vez com abas/chips de etapa (Novo 23, Contato 12, ...) no topo, em vez de rolagem horizontal.
- Skills: `impeccable` (adapt), `design-taste-frontend`.
- Testes: vitest do card (selo não sobrepõe: título e selo em blocos distintos; ação por teclado muda etapa); e2e em 360 px: sem rolagem horizontal da página, trocar etapa funciona por toque; spec da etapa 1 passa para o Funil.

### 4. Imóveis e tabelas (padrão de lista)

- Arquivos: `apps/web/src/cadastros/` (imóveis), `design/componentes/PaginaLista.tsx`, `TabelaDados.tsx`.
- Filtros: barra que quebra em linhas (`flex-wrap`, gap do token); busca com placeholder curto ("Buscar código ou endereço") e largura mínima 240 px; no telefone os filtros ficam atrás de botão "Filtros" abrindo `Drawer`.
- Pretensão e situação via `SeloStatus` com rótulo legível ("Locação", "Venda", "Ambos"), nunca o valor cru do banco; mapeamento em um único lugar.
- Tabela: no telefone vira lista de cartões (código + situação no topo, endereço, tipo/pretensão em segunda linha); ações em menu "⋯". Cabeçalho `sticky` no desktop.
- Exportar: grupo único de botões secundários; no telefone, um menu "Exportar".
- Skills: `impeccable` (adapt, polish), `design-taste-frontend`.
- Testes: vitest do mapeamento de rótulos (todos os valores de pretensão e situação, incluindo valor desconhecido); vitest `TabelaDados` renderiza modo cartão abaixo do ponto de quebra; e2e 360 px: sem rolagem horizontal, filtro abre/fecha, exportar abre menu; checagem do select em claro/escuro (sem cinza do sistema).

### 5. Produtividade, Agenda (e demais abas)

- Arquivos: `apps/web/src/produtividade/` (agenda, Kanban de tarefas, notas, tabelas livres).
- Card de compromisso: título com `line-clamp: 2`; ações "Detalhes" e "Excluir" saem do card: clique abre `Drawer` de detalhes; "Excluir" vai para dentro do drawer com `ConfirmacaoDialog`. Nada de botão estourando coluna.
- Barra superior: agrupar (navegação: Hoje + setas; visão: Semana/Mês/Dia como controle segmentado; data de referência; ações à direita). No telefone, em duas linhas, com ações abaixo.
- Telefone: visão Semana vira lista por dia (agenda vertical) ou 3 dias; mini-calendário e categorias colapsam em `Drawer`/acordeão; padrão inicial = Dia.
- Skills: `impeccable`, `design-taste-frontend`, `motion-design` (abrir/fechar drawer, troca de visão).
- Testes: ajustar `apps/web/src/produtividade/produtividade.test.tsx` (já tem alteração pendente na árvore: **não sobrescrever**, ler antes e mesclar); casos: excluir exige confirmação, título longo não quebra layout, controle segmentado troca a visão; e2e 360 px sem rolagem horizontal; `prefers-reduced-motion` desativa a transição.

### 6. Shell, navegação e demais telas (responsividade global)

- Arquivos: `apps/web/src/shell/shell.css`, componentes do shell, telas restantes (Placas, Dashboards, Início, Financeiro, Contratos, Operações...).
- Pontos de quebra únicos (ex.: 640, 1024) em tokens/CSS, usados por todos. Menu lateral vira `Drawer` com botão hambúrguer abaixo de 1024 px; cabeçalho enxuto; `padding` lateral 16 px no telefone.
- Formulários (`FormularioGrade`): uma coluna no telefone, rótulo acima do campo, botões de ação fixos no rodapé do drawer.
- Gráficos (`graficos/`, `GraficosBklit.tsx`): altura mínima, legenda abaixo no telefone, sem tooltip dependente de hover (toque mostra o valor).
- Revisar uma tela por vez do relatório da etapa 1, corrigindo cada achado restante.
- Skills: `impeccable` (adapt), `dataviz` (gráficos), `motion-design`.
- Testes: e2e `layout-responsivo.spec.ts` percorre todas as rotas em 360, 768 e 1280 px, claro e escuro: sem rolagem horizontal da página, alvos ≥ 44 px no telefone, axe sem violação séria; vitest dos componentes do shell (menu abre/fecha, foco preso no drawer, `Esc` fecha).

### 7. Desempenho e segurança

- `web-perf`: medir LCP, CLS e INP antes/depois nas rotas Funil, Imóveis, Agenda em perfil de telefone (4x CPU lento). CLS ≤ 0,1; não regredir LCP. Imagens e ícones sem layout shift.
- `security-and-hardening`: só conferir se as etapas tocaram em `dangerouslySetInnerHTML`, URL ou `localStorage`. Se não tocaram, registrar "não aplicável".
- Teste: relatório com números em `docs/revisao-frontend/LAYOUT-DESEMPENHO.md`.

### 8. Fechamento

- Capturar de novo em `docs/revisao-frontend/layout-depois/` (mesmas telas e larguras da etapa 0) e montar comparação antes/depois.
- `ponytail-review` no diff: lógica, linhas desnecessárias, CSS duplicado.
- `verify-and-stop`: rodar e colar a saída de:
  - `pnpm --filter web test`
  - `pnpm typecheck`
  - `pnpm lint` (biome)
  - `pnpm test:e2e` (inclui `layout-responsivo.spec.ts` e axe)
- Critérios de aceite (todos obrigatórios):
  1. Nenhuma sobreposição ou corte nas 3 telas das evidências em 360, 768 e 1280 px.
  2. Zero rolagem horizontal da página em qualquer rota em 360 px.
  3. Um único sistema de botões e controles; nenhum `select`/`checkbox` com visual nativo.
  4. Alvos de toque ≥ 44 px no telefone; contraste ≥ 4.5:1 em claro e escuro.
  5. Todos os testes acima verdes; nenhum teste existente removido ou enfraquecido.
- Entregar: lista de arquivos alterados, o que NÃO foi feito, riscos e telas não verificadas.

## Fora do escopo

Redesenho de marca, novos tokens de cor, tema novo, bibliotecas de UI, app mobile nativo, mudanças de backend.
