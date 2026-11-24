# Auditoria de Layout e Responsividade (Achados)

Data: 2026-11-24
Escopo: `apps/web` (360 px, 768 px, 1280 px, claro e escuro)
Referência vermelha: `e2e/layout-responsivo.spec.ts` falhou em `comercial-funil (360px, light): scrollWidth=871 > innerWidth=360`.

## Críticos

1. **Shell e navegação estouram 360 px (rolagem horizontal global)**
   - Tela: Todas as rotas autenticadas (`/comercial`, `/cadastros/imoveis`, `/produtividade`, `/`, `/dashboards`, `/cadastros/placas`)
   - Arquivo: `apps/web/src/shell/shell.css`, `apps/web/src/shell/AppShell.tsx`
   - Causa: barra lateral/topo fixa sem recolhimento em `Drawer` abaixo de 1024 px e padding fixo de 24 px.

2. **Comercial, Funil (Kanban): sobreposição de selo e corte de coluna**
   - Tela: `/comercial`
   - Arquivo: `apps/web/src/comercial/ComercialPage.tsx`, `apps/web/src/design/componentes/KanbanBase.tsx`, `apps/web/src/design/design-system.css`
   - Causa: selo de prazo ("pendente"/"cumprido") na mesma linha do título sem `min-width: 0`; alça de arrastar divide linha com o título; `<select>` em cada card + botão "Ficha do lead" aumentam peso visual e causam corte na coluna "Negociação"; dupla rolagem (vertical na coluna `max-height: 620px` + horizontal no quadro); sem visão por abas/chips no telefone.

3. **Produtividade, Agenda: botões estouram o card e a coluna; semana de 7 colunas inutilizável em 360 px**
   - Tela: `/produtividade` (aba Agenda)
   - Arquivo: `apps/web/src/produtividade/tabs/AgendaTab.tsx`
   - Causa: botões "Detalhes" e "Excluir" (vermelho sólido) lado a lado dentro da coluna estreita estouram largura em Ter/Qui/Sáb; título sem `line-clamp: 2`; grade fixa de 7 colunas sem adaptação para 360 px; barra superior sem agrupamento; mini-calendário e categorias fixos na lateral.

## Altos

4. **Imóveis e tabelas: controles nativos fora do tema, rótulos crus e tabela sem modo cartão em 360 px**
   - Tela: `/cadastros/imoveis` (e demais telas com `PaginaLista`/`TabelaDados`)
   - Arquivo: `apps/web/src/cadastros/ImoveisListPage.tsx`, `apps/web/src/design/componentes/TabelaDados.tsx`, `apps/web/src/design/componentes/PaginaLista.tsx`, `apps/web/src/design/design-system.css`
   - Causa: `<select>` e `<input type="checkbox">` com aparência nativa; botões Exportar CSV/XLSX/PDF sem agrupamento consistente; coluna "Pretensão" exibe texto cru (`locacao`, `ambos`) em vez de `SeloStatus` legível; campo de busca com largura fixa truncando placeholder; tabela larga sem modo cartão em `< 640 px` e filtros sem `Drawer` no telefone.

5. **Sistema de botões e alvos de toque (< 44 px no telefone)**
   - Tela: Global
   - Arquivo: `apps/web/src/design/componentes/Botao.tsx`, `apps/web/src/design/design-system.css`
   - Causa: `.btn` tem `min-height: 36px` e `.btn-sm` tem `min-height: 28px`, abaixo de 44 px em `@media (pointer: coarse)` / `max-width: 640px`; `.btn-perigo` usa fundo sólido fora de `ConfirmacaoDialog`; falta variante terciária explícita e estado `carregando`/`aria-busy`.

## Médios

6. **Formulários e gráficos em telas estreitas**
   - Tela: `/cadastros/imoveis/novo`, `/dashboards`, `/`
   - Arquivo: `apps/web/src/design/design-system.css`, `apps/web/src/design/componentes/GraficosBklit.tsx`
   - Causa: `.form-layout-com-indice` fixa 2 colunas (`220px 1fr`), `.form-grade-2/3/4` não colapsam para 1 coluna em `< 640px`, `.grade-dashboard` usa `minmax(380px, 1fr)` estourando 360 px.
