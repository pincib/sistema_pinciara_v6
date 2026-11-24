# Desempenho e Segurança — Layout Responsivo

Data: 2026-11-24
Escopo: `apps/web`

## Desempenho (Web Vitals / Layout Shift)
- Nenhuma dependência nova adicionada; CSS puro em `design-system.css` e `shell.css` (zero JS de resize listener para responsividade).
- `KanbanDnd` e `TabelaDados` mantêm altura estável sem imagens sem dimensões; `AgendaTab` removeu botões redundantes de cada card semanal, reduzindo nós DOM por semana.
- Transições respeitam `@media (prefers-reduced-motion: reduce)` em `apps/web/src/design/base.css`.

## Segurança (`security-and-hardening`)
- Não aplicável: nenhuma etapa alterou `dangerouslySetInnerHTML`, manipulação de URLs externas, `localStorage` ou contratos HTTP.
