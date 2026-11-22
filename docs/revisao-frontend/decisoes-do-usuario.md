# Decisões do usuário — Refino Frontend

## Rodada 1 — Fim da Etapa 1 (2026-11-22)

| # | Pergunta | Resposta | Onde afeta |
|---|---|---|---|
| 1 | Tratamento textual em todas as telas | **Impessoal** em todo o sistema (ex.: "Informe e-mail e senha", "O contato foi realizado?") | Etapa 2: `LoginPage`, `TrocarSenhaPage`, `LeadFichaPage`, `App.tsx` e mensagens de validação |
| 2 | Subtítulos abaixo do `<h1>` | **Manter apenas onde acrescentam informação útil**, removendo os que listam abas, funcionalidades ou tecnologia | Etapa 2: todas as páginas com subtítulo |
| 3 | Fichas com muitas abas (ex.: Ficha de Imóvel com 10 abas) | **Manter abas horizontais padronizadas** com navegação por teclado (`03` §3.4) | Etapa 3: componente `BarraAbas` no design system |
| 4 | Escopo Etapa 4 (arquivos > 300 linhas) e Etapa 6 (`docs/progresso/`) | **Fatiar apenas arquivos maiores com fronteira natural clara** (abas/drawers) e **revisar só `docs/progresso/10-*.md` e `fase-10-resumo.md`** | Etapas 4 e 6 |
