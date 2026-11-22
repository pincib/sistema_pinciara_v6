# Contagens dos detectores (Seção 5.5) — Linha de base (Etapa 1)

Data: 2026-11-22 · Branch: `refino-frontend` · Base: `7ee18c8` (`refino 0: estado inicial`)

| Detector | Comando / Alvo | Bruto (antes) | Real após revisão manual (antes) | Observação |
|---|---|---:|---:|---|
| D1 — Emoji e símbolos decorativos (proibidos) | `apps/web/src`, `e2e` | 1 | 0 | Único match em `componentes.test.tsx` (teste que proíbe emoji) |
| D2 — Estilo inline (`style={{`) | `apps/web/src` | 459 | ~445 | 67 arquivos; minoria é dinâmico (barras de progresso, dnd-kit transform) |
| D3 — Cor literal fora dos tokens | `apps/web/src` (`!tokens*`) | 3 | 0 | Apenas `tema.test.tsx` testando hex dos tokens |
| D4 — Efeitos decorativos (`box-shadow` etc.) | `apps/web/src` | 4 | 4 | `shell.css` (3 `box-shadow` pesados) e `nucleo.css` (1 `box-shadow` pesado) |
| D5 — Comentários narrativos | `apps/web/src`, `e2e` | 0 | 0 | Limpo |
| D6 — Códigos internos (`P1..P19`, `etapa 10.x`) | `apps/web/src`, `e2e` | 6 | 4 | `ContratoFichaPage.tsx` (`P11`), `IrrfFeriadosTab.tsx` (`P2`), `comercial.test.tsx` (`10.9`/`P10`), `financeiro.test.tsx` (`P2`); 2 falsos positivos (`Ol%C3%A1`) |
| D7 — Tom genérico / propaganda | `apps/web/src` | 0 | 0 | Limpo |
| D8 — Placeholder óbvio / vazio genérico | `apps/web/src` | 9 | 8 | 8 estados vazios "Nenhum(a) ... encontrado(a)" + 1 teste |
| D9 — Jargão técnico em `.tsx` | `apps/web/src` (`*.tsx`) | 29 | 8 | Texto visível: `ProdutividadePage.tsx` (Tiptap, ICS), `AgendaTab.tsx` (ICS x4), `produtividade.test.tsx` (ICS/Tiptap); demais são nomes de variáveis/imports (`payload`, `@tiptap`) |
| D10 — Travessão longo (`—`) em `.tsx` | `apps/web/src` (`*.tsx`) | 60 | ~35 | Mistura de placeholder de célula vazia (`"—"`), separador em frases de UI (`FaixaDesligado` etc.) e `describe("10.x — ...")` em testes |
| D11 — Resíduos (`console.log`, `TODO`, `any`) | `apps/web/src` | 2 | 0 | 2 falsos positivos (`METODOS_MUTACAO` casa com `TODO`) |
| Arquivos `.ts`/`.tsx` > 300 linhas | `apps/web/src` | 45 | 45 | Inclui 10 arquivos de teste e 5 arquivos `*Api.ts`; maior: `PlacasPage.tsx` (829 linhas) |

## Chunks do build (`pnpm --filter @pinciara/web build`) — Etapa 0

- Total de build: `2.20s`, 2860 módulos transformados.
- Maiores chunks JS (gzip):
  - `vendor-tiptap`: 400.71 kB (gzip 127.00 kB)
  - `vendor-recharts`: 427.25 kB (gzip 120.38 kB)
  - `vendor-react`: 250.21 kB (gzip 79.59 kB)
  - `index`: 169.16 kB (gzip 44.87 kB)
  - `vendor-zod`: 91.35 kB (gzip 25.81 kB)
  - `FinanceiroPage`: 44.80 kB (gzip 10.46 kB)
  - `OperacoesPage`: 33.09 kB (gzip 6.80 kB)
  - `AdminPage`: 32.33 kB (gzip 7.96 kB)
  - `ProdutividadePage`: 27.45 kB (gzip 7.14 kB)
- CSS:
  - `index.css`: 19.02 kB (gzip 4.06 kB)
  - `FinanceiroPage.css`: 1.06 kB (gzip 0.42 kB)
