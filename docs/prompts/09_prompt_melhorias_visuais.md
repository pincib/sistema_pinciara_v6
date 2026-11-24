# Prompt: melhorias visuais, dashboards, placas e agenda

Projeto: plataforma_pinciara_v6. Frontend em apps/web (React + Vite), API em apps/api (NestJS), pacote compartilhado em packages/shared.

## Decisões já tomadas

- Pretensão (alugar/comprar/ambos): guardar na placa. Usar esta opção se não houver outra definição.
- Gráficos: copiar os componentes do bklit (pie, heatmap, funil, área), somente após checar a licença. Se a licença não permitir, usar Recharts e fazer heatmap e funil do zero.
- Agenda: só web (apps/web). Não mexer em mobile.
- Dark mode: grafite frio, cinza com leve tom azulado, sem o azul escuro atual.

## Ordem de execução

Cada etapa termina com testes verdes antes da próxima.

### 1. Dark mode (tokens)

- Arquivo: apps/web/src/design/design-system.css
- Mudar só os tokens de cor do tema escuro para grafite frio. Não mudar componentes.
- Skills: design-taste-frontend, impeccable
- Testes: `pnpm --filter web test` (design/componentes.test.tsx); checagem visual das telas principais no modo escuro; contraste de texto ≥ 4.5:1.

### 2. Estoque mínimo com pretensão (placas)

- Backend primeiro: campo de pretensão na placa (enum: ALUGUEL, COMPRA, AMBOS), migração que preserva placas existentes (valor padrão), DTO com validação, service e repositório.
- Depois UI: seletor de pretensão no formulário de estoque mínimo em apps/web/src/placas/PlacasPage.tsx.
- Skills: tdd (teste antes da regra), security-and-hardening (validação do DTO), surgical-patch, lean-build
- Testes: apps/api vitest (service e DTO, incluindo migração em banco de teste); apps/api/test/contratos-rotas/rotas-permissoes.test.ts; web (placas); `pnpm typecheck`.

### 3. Gráficos (componentes)

- Componentes em apps/web/src/graficos/GraficosCompartilhados.tsx e em apps/web/src/design/componentes/.
- Adotar o código do bklit ou o plano alternativo, conforme a licença. Aplicar as cores do grafite frio.
- Skills: dataviz, impeccable
- Testes: web vitest (design/componentes.test.tsx); checagem visual na página de vitrine apps/web/src/design/VitrineDesignPage.tsx.

### 4. Variáveis dos dashboards

- Arquivos: apps/web/src/dashboards/DashboardsPage.tsx e apps/web/src/dashboards/InicioPage.tsx.
- Definir métricas, filtros e período. Usar os novos gráficos da etapa 3.
- Skills: dataviz, tdd
- Testes: web (dashboards/dashboards.test.tsx); e2e e2e/dashboards.spec.ts.

### 5. Kanban (funil)

- Arquivos: apps/web/src/produtividade/tabs/KanbanTarefasTab.tsx e apps/web/src/design/componentes/KanbanBase.tsx.
- Melhorar a visualização sem quebrar o arraste entre colunas. Reutilizar KanbanBase.
- Skills: impeccable, surgical-patch
- Testes: web (produtividade/produtividade.test.tsx); e2e e2e/produtividade.spec.ts.

### 6. Agenda (web)

- Arquivo: apps/web/src/produtividade/tabs/AgendaTab.tsx.
- Redesenhar conforme as 4 imagens de referência anexadas: visão semana com blocos coloridos, mini calendário, painel lateral de calendários e categorias, modal de evento. Só o layout web.
- Skills: impeccable, design-taste-frontend
- Testes: web (produtividade/produtividade.test.tsx); e2e e2e/produtividade.spec.ts; checagem visual nas larguras de desktop.

### 7. Verificação final

- Rodar, na raiz: `pnpm lint`; `pnpm typecheck`; `pnpm test`; `pnpm --filter web build`; e2e produtividade, dashboards e comercial.
- Skills: verify-and-stop, ponytail (revisão final: remover código sem uso)
- Entregar: lista do que foi pulado, riscos (migração da pretensão, licença do bklit) e resultado de cada comando, sem resumir falhas.

## Regras gerais

- Menor mudança que funcione completa. Reutilizar componentes e tokens existentes. Nenhuma dependência nova sem justificativa.
- Ao alterar uma função, fazer grep de todos os callers antes de editar; corrigir testes e fixtures afetados.
- Não quebrar dados existentes.
- Commits: uma etapa por commit, mensagem em Conventional Commits.
