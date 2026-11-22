# Prompt — Correção da Auditoria (Plataforma Pinciara v6)

Atue como engenheiro sênior responsável por corrigir os achados da auditoria documentada em `docs/revisao/RELATORIO-AUDITORIA.md` (e nos arquivos detalhados `docs/revisao/etapa-*.md`).

## 1. Skills obrigatórias
Antes de iniciar as alterações de cada frente, leia e siga as instruções das seguintes skills disponíveis no ambiente:
- `surgical-patch`: para aplicar correções cirúrgicas com prova de regressão e preservação de comportamento.
- `security-review`: para validar as correções de IDOR, `LeadPolicy`, CSP, `trust proxy` e `LIKE`.
- `supabase-postgres-best-practices`: para ajustes de `pg.Pool`/Supavisor, migração `0049`, `FOR UPDATE`, retry `40001`/`40P01` e paginação.
- `modern-web-guidance` e `vercel-react-best-practices`: para correções de frontend (`AbortController`, `cliente.ts`, `NotasTab`, `AgendaTab`, CSP/Tiptap).
- `playwright-testing`: para validar e expandir a suíte E2E.
- `verify-and-stop`: para validação final dos gates ao término de cada onda.

## 2. Alinhamento inicial (Seção 8 do relatório)
Antes de alterar código da Onda 0/1, confirme comigo (ou aplique o padrão recomendado caso já esteja decidido):
1. **P3 (Anexos no Google Drive):** Shared Drive/Google Workspace com Service Account, OAuth ou manter desligado no primeiro deploy.
2. **A-2.4 (Kanban e Tabelas Livres):** Modelo colaborativo da equipe (qualquer usuário com `produtividade:escrever`) ou restrito ao autor/gestor.
3. **A-1.3 (Repasses):** Manter `@Permite("financeiro", "gerenciar")` e atualizar `01` §11.7.

## 3. Etapas de Correção (executar uma onda por vez e validar antes de avançar)

### Onda 0 — Bloqueadores de Deploy
Consulte `etapa-2-seguranca.md`, `etapa-4-banco-migracoes.md`, `etapa-7-frontend.md` e `etapa-8-producao.md`:
1. **A-8.3 / A-7.1:** Ajustar CSP `style-src` em `vercel.json` e configurar `injectCSS: false` no Tiptap (ou estratégia compatível sem quebrar os 472 estilos inline + Recharts).
2. **A-8.1 / A-1.1:** Implementar o endpoint `GET /api/v1/jobs/executar-diario` esperado pelo Vercel Cron e verificar a cobertura dos jobs faltantes.
3. **A-8.2:** Bloquear fallback silencioso para `MemoriaArmazenamento` em produção (`anexos.module.ts` / `armazenamento.port.ts`) conforme decisão de P3.
4. **A-8.4:** Configurar `trust proxy` no Express (`app.factory.ts`).
5. **A-8.5 / A-4.1:** Configurar `max`, `ssl` e timeouts no `pg.Pool` (`banco.ts`) e remover `options: "-c search_path=public"` incompatível com Supavisor porta 6543.
6. **A-8.6:** Limpar cache de promise rejeitada no cold start serverless (`apps/api/api/index.ts`).
7. **A-2.3:** Remover `falha_login` do lock advisory global da tabela `auditoria` (`auth.service.ts` / `auditoria.hash.ts`).

### Onda 1 — Segurança, Financeiro e Regras de Negócio
Consulte `etapa-1-aderencia-spec.md`, `etapa-2-seguranca.md`, `etapa-3-dinheiro-financeiro.md` e `etapa-5-backend.md`:
1. **A-2.1:** Corrigir IDOR / bug de namespace em `AnexosVoterService` (`corretor_id` vs `usuarioId`).
2. **A-2.2:** Remover vínculo por e-mail e caminhos fail-open em `LeadPolicy`.
3. **A-1.3:** Adicionar `@RestritoAGestor()` em `GET /usuarios` (`usuarios.controller.ts`) e alinhar spec se aplicável.
4. **A-3.2:** Adicionar `FOR UPDATE` em `repasses` durante `estornarBaixa` (`baixas.service.ts`) e implementar retry para erros `40001`/`40P01`.
5. **A-3.1:** Implementar os 5 bloqueios da spec no fechamento do mês e exigir justificativa ao fechar com avisos (`fechamentos.service.ts`).
6. **A-3.3:** Paginar `verificarCadeiaRazao` (`razao.hash.ts`) para não carregar toda a tabela em RAM.
7. **A-5.1:** Envolver ativar/desativar módulo em transação e registrar auditoria (`modulos.registry.ts`).
8. **A-5.2:** Trocar hard delete por soft delete (lixeira) e registrar `antes` na auditoria em `removerQuadro` (`kanban.service.ts`).
9. **A-7.2:** Tratar `401` globalmente e adicionar `try/catch` no `JSON.parse` em `cliente.ts`.
10. **A-1.2 / A-4.2:** Criar migração `0049` adicionando `contrato_id` em `kanban_cards` e atualizar `db/types.ts`.
11. **A-3.4:** Corrigir recorrência mensal da agenda para calcular em `America/Sao_Paulo` (`agenda.service.ts`).

### Onda 2 — Qualidade, Frontend e Manutenção
Consulte `etapa-6-testes.md`, `etapa-7-frontend.md` e `etapa-9-divida-excesso.md`:
1. **A-5.3:** Remover resíduos de `to_regclass` em tabelas permanentes.
2. **A-5.4:** Adicionar cache curto nos 3 guards de requisição (`sessao.guard.ts`, `modulos.registry.ts`, `permissoes.service.ts`).
3. **A-2.6:** Escapar `%` e `_` em queries `LIKE`.
4. **A-3.5:** Endurecer `tools/check-no-float.ts` (`Number.parseFloat`, `Math.floor/ceil/trunc`, `+valor`).
5. **A-7.3 / A-7.4 / A-7.5 / A-7.6:** Unificar os 3 `fetch` diretos no `cliente.ts`, adicionar `AbortController` nos `useEffect` de fetch, completar ações de Notas/Agenda e padronizar tratamento de `409`.
6. **A-6.1 / A-6.2:** Adicionar gate `pg_dump --schema-only` e matriz HTTP `perfil × rota` (`rotas-permissoes.test.ts`).
7. **A-8.7 / A-8.8:** Atualizar `/health` com `SELECT 1` e métricas, e incluir E2E + validação de `api/index.ts` no CI (`.github/workflows/qualidade.yml`).
8. **A-9.1 / A-9.2:** Atualizar `README.md` / `02_roadmap.md` e remover `@dnd-kit/sortable` não utilizado.

## 4. Testes e Validação Obrigatória
Para **cada onda**, crie ou atualize testes unitários/integração cobrindo os cenários corrigidos (especialmente IDOR, `LeadPolicy`, `estornarBaixa` concorrente, fechamento com 5 bloqueios, `executar-diario` e `falha_login` sem lock global) e execute a bateria completa:
- `pnpm lint`
- `pnpm typecheck`
- `pnpm check:float`
- `pnpm --filter @pinciara/web build`
- `pnpm test`
- `pnpm test:e2e`

Ao final de cada onda, reporte o diff resumido, os testes novos/atualizados e a saída exata dos comandos acima antes de seguir para a próxima onda.
