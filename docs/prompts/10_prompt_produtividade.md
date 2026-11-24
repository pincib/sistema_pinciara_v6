# Prompt: produtividade (kanban, agenda, notas vinculadas)

Projeto: plataforma_pinciara_v6. Frontend em apps/web (React + Vite), API em apps/api (NestJS + Kysely), pacote compartilhado em packages/shared (schemas zod).

## O que já existe (verificar antes de criar)

- Kanban: `CriarQuadroKanbanSchema` já tem `nome` e `tipo` (tarefas, funil_interno, geral); a API já cria quadros. Cards têm `descricao`, mas não há campo/lista de observações. Arquivos: apps/api/src/produtividade/kanban/*, apps/web/src/produtividade/tabs/KanbanTarefasTab.tsx.
- Agenda: `VISIBILIDADES_AGENDA = privado | publico | perfis | pessoas` já existe no schema. Eventos têm `descricao`, sem observações. Arquivos: apps/api/src/produtividade/agenda/*, apps/web/src/produtividade/tabs/AgendaTab.tsx (675 linhas).
- Notas: `CriarNotaSchema` só tem `imovel_id`. Falta lead e proprietário (proprietário = pessoa). Migração base: 0044_notas.ts. Arquivos: apps/api/src/produtividade/notas/*, apps/web/src/produtividade/tabs/NotasTab.tsx.
- Última migração: 0050_placa_minimos_pretensao.ts. A próxima é 0051.

## Decisões e premissas (confirmar só se algo contradizer o código)

- Vários quadros: o backend já suporta. O trabalho é na UI (seletor de quadros, criar, renomear, arquivar) e no propósito do quadro (campo `tipo` já cobre; não criar tipo novo sem motivo).
- Observações: tabela própria de observações, com autor e data, em vez de coluna de texto. Uma tabela serve card do kanban e evento da agenda (colunas `card_id` e `evento_id`, uma delas preenchida, com CHECK). Só criar/listar/excluir a própria. Sem edição.
- Agenda mostra tarefas: cards do kanban com `prazo` aparecem no calendário, somente leitura, com link para o card. Premissa: "tarefas" = cards do kanban. Se a pessoa quis outra coisa, parar e perguntar.
- Visões dia, semana e mês: três modos no AgendaTab, mesma fonte de dados, com a query `inicio`/`fim` já existente.
- Visibilidade: a UI oferece só Pessoal (`privado`) e Público (`publico`). Os valores `perfis` e `pessoas` ficam no schema e na API, sem mudar. Eventos já criados continuam válidos. Regra de leitura: privado só para o criador; público para todos os perfis. Conferir no repositório da agenda que o filtro por criador está no servidor, não só na tela.
- Notas vinculadas: acrescentar `lead_id` e `pessoa_id` (proprietário) em `notas`, além do `imovel_id` existente. Uma nota pode ter mais de um vínculo. Nas fichas de imóvel, lead e proprietário, mostrar uma aba/lista "Notas" com as notas vinculadas e atalho para criar nota já vinculada. Fichas: LeadFichaPage.tsx e as páginas de cadastros (imóvel, pessoa).

## Ordem de execução

Cada etapa termina com testes verdes e um commit antes da próxima. Antes de editar qualquer função existente: grep de todos os callers.

### 0. Leitura e plano curto

- Ler: os três módulos da API, os três schemas em packages/shared/src/produtividade.schemas.ts, as três abas web, produtividade.test.tsx, e2e/produtividade.spec.ts, e a migração 0044.
- Confirmar as premissas acima contra o código. Listar o que já existe e dispensa trabalho.
- Skills: ponytail (ultra: cortar o que o código já faz), investigate-first (só se algo não bater).
- Teste: nenhum. Saída: lista de arquivos a tocar.

### 1. Kanban: vários quadros (web)

- UI: seletor de quadro, botão criar quadro (nome + tipo), renomear, arquivar. Lembrar o último quadro aberto. Reutilizar KanbanBase (apps/web/src/design/componentes/KanbanBase.tsx). Não quebrar o arraste.
- Backend só se faltar: listar quadros do usuário, arquivar. Soft delete já existe (migração 0049).
- Skills: tdd (teste do seletor antes), surgical-patch, impeccable (estado vazio, foco, teclado).
- Testes: produtividade.test.tsx (criar e trocar de quadro); apps/api test do service de kanban se mudar; e2e/produtividade.spec.ts (criar segundo quadro, cards não vazam entre quadros).

### 2. Observações em tarefas (kanban) e em eventos (agenda)

- Backend primeiro, nesta ordem:
  1. Migração 0051: tabela `produtividade_observacoes` (id, card_id nullable, evento_id nullable, autor_id, texto, criado_em; CHECK exatamente um dos dois; FK com índice; soft delete como o resto). Migração reversível, sem tocar dados existentes.
  2. Tipos em apps/api/db/types.ts e schema zod em packages/shared (texto trim, 1 a 2000).
  3. Repository, service e rotas: listar, criar, excluir a própria. Permissão: quem vê o card ou evento vê as observações; evento privado só o criador.
  4. Registrar permissões em apps/api/test/contratos-rotas/rotas-permissoes.test.ts.
- Depois UI: lista de observações + campo de adicionar dentro do detalhe do card e do evento.
- Skills: tdd, security-and-hardening (autorização por objeto, IDOR em evento privado, validação do texto), api-security-review (rotas novas), surgical-patch.
- Testes: vitest da API (service: criar, listar, apagar alheia negado, evento privado de outro usuário negado; migração sobe e desce em banco de teste); contratos de rotas; web (adicionar e listar); `pnpm typecheck`.

### 3. Agenda: dia, semana, mês + tarefas no calendário

- Em AgendaTab.tsx: alternador Dia | Semana | Mês. Busca por intervalo conforme o modo. Mês mostra no máximo N itens por dia com "+mais".
- Incluir cards do kanban com `prazo` no intervalo (endpoint de leitura ou reuso do existente; somente leitura, estilo diferente de evento).
- Dividir AgendaTab em componentes por visão se passar do tamanho razoável; sem abstração além disso.
- Skills: impeccable, design-taste-frontend (layout), dataviz não se aplica, tdd para a lógica de intervalo (início/fim de dia, semana, mês, fuso, virada de mês).
- Testes: unit da função de intervalo; produtividade.test.tsx (troca de modo, evento e card aparecem no dia certo); e2e/produtividade.spec.ts; checagem visual em desktop nas três visões.

### 4. Agenda: visibilidade Pessoal / Público

- Formulário do evento: seletor de duas opções (Pessoal, Público). Padrão: Pessoal. Indicador visual no bloco do evento.
- Backend: confirmar e testar que listar eventos filtra por visibilidade no servidor.
- Skills: security-and-hardening, tdd.
- Testes: service da agenda (usuário B não lê evento privado de A; lê público de qualquer perfil); web (seletor); e2e com dois usuários.

### 5. Notas vinculadas a imóvel, lead e proprietário

- Backend: migração 0052 adiciona `lead_id` e `pessoa_id` (nullable, FK, índices) em `notas`; ajustar schemas Criar/Atualizar e filtro `FiltroNotasSchema` para filtrar por vínculo; types.ts.
- Web: seletor de vínculos no editor de nota (busca por imóvel, lead, proprietário); lista "Notas" nas fichas de imóvel, lead e proprietário com criação já vinculada.
- Respeitar o controle de versão otimista já existente (`versao`). Notas na lixeira não aparecem nas fichas.
- Skills: tdd, surgical-patch, security-and-hardening (quem vê a nota vê o vínculo; sem vazar dados de lead/pessoa).
- Testes: service de notas (criar com cada vínculo, filtrar, vínculo inexistente rejeitado); migração sobe e desce; web (NotasTab e uma ficha); e2e/produtividade.spec.ts e e2e/comercial.spec.ts (nota na ficha do lead).

### 6. Verificação final

- Na raiz: `pnpm lint`; `pnpm typecheck`; `pnpm test`; `pnpm --filter web build`; e2e produtividade, comercial e cadastros.
- Skills: verify-and-stop, ponytail-review (remover código sem uso), code-review.
- Entregar: resultado de cada comando sem resumir falhas, lista do que foi pulado e riscos (migrações 0051 e 0052 em dados reais, premissa "tarefas = cards", regra de visibilidade).

## Regras gerais

- Menor mudança que funcione completa. Reutilizar componentes, tokens e padrões existentes. Nenhuma dependência nova sem justificativa.
- Backend antes da UI. Teste antes da regra quando a etapa tem lógica nova.
- Não quebrar dados existentes. Migrações reversíveis.
- Commits: uma etapa por commit, Conventional Commits.
