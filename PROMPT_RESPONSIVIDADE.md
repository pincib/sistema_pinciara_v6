# Prompt: Responsividade do frontend (apps/web)

## Contexto

Plataforma Pinciara v6: monorepo pnpm. Frontend em `apps/web` (Vite + React, ~96 `.tsx`).
Estilos centrais: `src/design/{tokens,base,design-system}.css` e `src/shell/shell.css`.
Já instalados: Playwright (`pnpm test:e2e`) e `@axe-core/playwright`. Gate geral: `pnpm qualidade`.

## Objetivo

Toda tela funciona em **360, 768, 1024 e 1440 px**: sem scroll horizontal da página,
sem texto/controle cortado, sem sobreposição, ações sempre alcançáveis.

## Regras

- Corrigir na raiz (tokens, design system, componentes base) antes de remendar tela por tela.
- Mobile-first, reaproveitando os breakpoints dos tokens. Sem breakpoint novo sem necessidade.
- Preferir CSS (grid/flex, `clamp()`, container queries, `dvh`) a lógica em JS.
- Não mudar regra de negócio, textos, API nem o desktop que já está correto.
- Sem dependências novas.
- Commits pequenos por área, em português: `fix(web): ...`.

---

## Skills a usar

| Etapa         | Skill                              | Para quê                                                    |
| ------------- | ---------------------------------- | ----------------------------------------------------------- |
| 1 Diagnóstico | `impeccable` (modo audit/critique) | Auditar UI e achar problemas de layout                      |
| 1 Diagnóstico | `web-perf`                         | Só se aparecer lentidão/CLS em mobile                       |
| 2 Correção    | `impeccable` (modo polish)         | Ajustar tokens, espaçamento e componentes                   |
| 2 Correção    | `surgical-patch`                   | Manter cada edição mínima e localizada                      |
| 3 Testes      | `verify-and-stop`                  | Provar os critérios sem ampliar escopo                      |
| 3 Testes      | `mattpocock-skills:tdd`            | Escrever o teste de overflow antes da correção, se desejado |
| 4 Revisão     | `code-review`                      | Revisar o diff final                                        |
| Qualquer      | `investigate-first`                | Quando a causa de um quebra-layout não for óbvia            |

---

## Etapa 1 — Diagnóstico (não editar nada)

1. Mapear como a responsividade é feita hoje: breakpoints em `tokens.css`, `@media`,
   shell (sidebar/topbar/menu mobile), componentes base.
2. Listar rotas principais e componentes reutilizáveis (tabelas, formulários, modais/drawers,
   filtros, cards, abas, paginação).
3. Subir o app, capturar cada rota nos 4 tamanhos (`resize_window`).
4. Registrar cada problema: **rota, largura, sintoma, arquivo/seletor provável, prioridade**.
   - P0: tela inutilizável ou ação inacessível
   - P1: layout quebrado ou scroll horizontal
   - P2: acabamento

Pontos obrigatórios:

- Menu do shell no mobile (colapsável, alvo de toque ≥ 44 px).
- Tabelas largas (cobranças, contratos, imóveis, pessoas): scroll interno controlado ou cards.
- Formulários: coluna única no mobile, labels visíveis, `inputmode`/`type` corretos.
- Modais/drawers: cabem na viewport, rolam internamente, fechar acessível.
- Valores monetários e datas longas não quebram o layout.
- `<meta viewport>` correto; sem `100vh` problemático; sem larguras fixas em px.
- Imagens, anexos e gráficos fluidos.

**Saída:** tabela de problemas priorizada. Aguardar confirmação antes da Etapa 2 (ou seguir direto, se autorizado).

## Etapa 2 — Correção

1. Tokens e `base.css`/`design-system.css` (causas compartilhadas).
2. Shell (navegação, topbar, container principal).
3. Componentes: tabela, formulário, modal/drawer, filtros, cards.
4. Telas P0, depois P1, depois P2.

Um commit por bloco. Rodar `pnpm lint` e `pnpm typecheck` a cada bloco.

## Etapa 3 — Testes

### 3.1 Teste Playwright de overflow (novo)

Arquivo sugerido: `e2e/responsividade.spec.ts` (seguir a pasta/config já usada em `playwright.config.ts`).

Para cada rota principal × viewport `[360×740, 768×1024, 1024×768, 1440×900]`:

- Navegar e esperar a tela estabilizar.
- Falhar se `document.documentElement.scrollWidth > window.innerWidth`.
- Falhar se algum botão/link/input interativo tiver largura ou altura < 44 px no viewport de 360 px (alvo de toque).
- Rodar `@axe-core/playwright` e falhar em violações `serious`/`critical`.

### 3.2 Critérios de aceite

- [ ] Nenhum overflow horizontal em nenhuma rota principal nos 4 viewports.
- [ ] Menu do shell abre, navega e fecha no mobile.
- [ ] Tabelas legíveis e rolando só dentro do próprio container (ou em cards).
- [ ] Formulários completos e enviáveis a 360 px.
- [ ] Modais utilizáveis a 360 px × 740 px, com botão de fechar visível.
- [ ] Desktop 1440 px sem regressão visual (comparar com capturas da Etapa 1).
- [ ] Zero violações axe `serious`/`critical` novas.

### 3.3 Comandos

```powershell
pnpm lint
pnpm typecheck
pnpm test:e2e
pnpm qualidade
```

### 3.4 Verificação visual

Recapturar as telas P0/P1 corrigidas nos 4 tamanhos e comparar com as da Etapa 1.

## Etapa 4 — Revisão e entrega

- Rodar `code-review` no diff.
- Relatório final: o que foi achado, o que foi corrigido, o que ficou de fora (e por quê),
  o que não deu para verificar (ex.: dispositivos reais, Safari iOS).
