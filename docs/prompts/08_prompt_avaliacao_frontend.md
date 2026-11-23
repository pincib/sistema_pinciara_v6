# 08 — Prompt de avaliação e aprimoramento do frontend (Plataforma Pinciara v6)

> Cole este arquivo numa sessão do Claude Code, na raiz do repositório.
> Escopo: `apps/web`. Este prompt **avalia primeiro e só depois altera código**.
> Complementa o `06_prompt_refino_frontend.md` (refino de texto e padrão de tela, já executado em `docs/revisao-frontend/RELATORIO-REFINO.md`). Não repita o que ele já fez: use-o como linha de base.

---

## 0. Regras que valem o tempo todo

- Escreva e fale em português do Brasil, sem travessão longo (`—`) em texto de interface.
- **Fonte de verdade:** `docs/revisao-frontend/CARACTERISTICAS-FRONTEND.md`. Se uma característica (cor, fonte, tamanho, raio, texto de regra, componente) não estiver nesse arquivo, pergunte ao usuário antes de assumir. Não invente.
- Não altere: tokens visuais (`apps/web/src/design/`), `apps/api`, `packages/shared`, contrato HTTP, rotas, regras de negócio escritas na tela, `docs/v6/`, `docs/pendencias.md`.
- Não instale dependência nova. Não use CDN. Ícones Lucide locais, Inter local.
- Desktop 1280 px ou mais, claro e escuro.
- Mudança mínima: se resolve em uma linha ou em uma classe existente, não crie componente, abstração ou opção nova.

---

## 1. Skills a usar (e quando)

| Skill | Quando | Entrega |
|---|---|---|
| `impeccable` | Etapas 2 e 3: critique, audit e polish de tela e componente | Lista de achados com severidade |
| `design-taste-frontend` | Etapa 3: hierarquia, ritmo e consistência visual | Ajustes de layout dentro dos tokens |
| `web-perf` | Etapa 4: carregamento e interação (Core Web Vitals) | Medições antes e depois |
| `dataviz` | Etapa 3, se a tela tiver gráfico ou KPI (dashboards, `recharts`) | Ajustes de cor e legenda |
| `motion-design` | Etapa 3, para animações (`motion`) | Duração e easing revisados, sem animação decorativa |
| `security-and-hardening` | Etapa 4: `dangerouslySetInnerHTML`, URL, `localStorage`, tiptap | Achados de XSS e vazamento de dado |
| `ponytail-review` | Etapa 5: revisar o diff antes do commit | Achados de lógica e de linha desnecessária |
| `verify-and-stop` | Etapa 5: prova de que cada critério foi cumprido | Checklist com saída real dos comandos |

Não invoque skill que não esteja listada acima sem motivo escrito na resposta.

---

## 2. Etapas

### Etapa 0 — Linha de base (sem editar)

1. Leia `docs/v6/03_context.md` §3 e §4, `docs/revisao-frontend/RELATORIO-REFINO.md` e `apps/web/src/app/App.tsx`.
2. Rode, anotando as saídas: `pnpm --filter @pinciara/web typecheck`, `pnpm --filter @pinciara/web test`, `pnpm --filter @pinciara/web build`, `pnpm lint`.
3. Registre em `docs/revisao-frontend/avaliacao-frontend.md` o tamanho do bundle (`apps/web/dist`) e o número de testes passando.

**Pare aqui se algum comando já estiver vermelho.** Relate, não corrija nada fora do escopo.

### Etapa 1 — Inventário

Liste cada rota de `App.tsx` com: tipo de tela (lista, ficha, formulário, dashboard, kanban), arquivo, quantas vezes o mesmo bloco de código aparece. Gere uma tabela no arquivo de avaliação. Não altere código.

### Etapa 2 — Avaliação (sem editar)

Use `impeccable` (critique e audit) em cada tipo de tela, uma amostra por tipo. Para cada achado, registre:

- **Onde:** arquivo e linha, ou rota.
- **O que:** problema em uma frase.
- **Severidade:** `bloqueia uso`, `confuso`, `cosmético`.
- **Evidência:** captura de tela no claro e no escuro, ou trecho de código.

Cheque também, por tela:

- contraste de texto (mínimo 4,5:1) e foco visível pelo teclado;
- estado vazio, carregando e erro, cada um com texto próprio;
- rótulo de campo e mensagem de erro ligados ao campo;
- textos com cara de IA (frases de propaganda, "Bem-vindo", "Descubra", travessões).

Limite do achado: se não houver evidência, não registre.

### Etapa 3 — Aprimoramento

Corrija só os achados `bloqueia uso` e `confuso`, em ordem de severidade. Depois, `cosmético` só se a correção for uma classe ou um texto.

- Use `design-taste-frontend` para ajustes de hierarquia dentro dos tokens existentes.
- Use `dataviz` e `motion-design` só nas telas que têm gráfico ou animação.
- Não crie componente novo para uma estrutura que aparece em menos de três telas.
- Comentário só para o porquê que o código não mostra, em uma linha.

Cada correção vira um commit pequeno, com mensagem no formato `fix(web): <o que mudou>`.

### Etapa 4 — Desempenho e segurança

1. `web-perf`: rode o build, meça o tamanho dos chunks e o tempo de carregamento da rota inicial, antes e depois. Se a melhora for menor que 5 %, não mexa.
2. `security-and-hardening`: procure `dangerouslySetInnerHTML`, `href` vindo de dado, `localStorage` com dado sensível e `window.open` sem `rel`. Corrija o que encontrar; anote o resto em `docs/revisao-frontend/achados-fora-do-escopo.md`.

### Etapa 5 — Revisão e prova

1. `ponytail-review` no diff completo da branch (`git diff main...HEAD`). Corrija o que for bug ou linha sem uso.
2. `verify-and-stop`: rode, sem pular nenhum:

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm check:float
pnpm test:e2e
```

3. Escreva o relatório final em `docs/revisao-frontend/RELATORIO-AVALIACAO.md`: resultado, achados corrigidos, achados deixados (com motivo), antes e depois do bundle e dos testes.

---

## 3. Testes exigidos

- **Unitário (Vitest, jsdom):** para cada correção de lógica ou de estado, um teste no mesmo padrão de `apps/web/src/**/*.test.tsx`. Correção só de texto ou de classe não precisa de teste novo.
- **Acessibilidade (Playwright + Axe):** `e2e/acessibilidade-rotas.spec.ts` precisa passar, claro e escuro, em todas as rotas.
- **E2E:** `pnpm test:e2e` verde. Nenhum teste pode ser marcado `skip` para passar.
- **Regressão visual manual:** uma captura por tipo de tela, antes e depois, anexada no relatório.

Se um teste falhar, não o altere para passar. Descreva a falha, a causa provável e o que a confirmaria.

---

## 4. Critério de conclusão

- Etapas 0 a 5 concluídas, ou a etapa parada com motivo escrito.
- Todos os comandos da etapa 5 verdes, com a saída colada no relatório.
- Nenhum achado `bloqueia uso` deixado aberto sem motivo.
- Relatório em `docs/revisao-frontend/RELATORIO-AVALIACAO.md`.

## 5. Ao terminar

Responda com: o que mudou, o que foi deixado e por quê, os riscos que o usuário precisa conhecer, e o que não foi verificado (por exemplo, telas do mobile, que estão fora do escopo).
