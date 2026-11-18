# Etapa 6.4 — Rodízio e SLA de 1 hora

## Resumo
Implementados a fila determinística de rodízio (`apps/api/src/comercial/rodizio.ts`) — ordenada por menor carga de leads abertos com desempate por menor `id` e exclusão de corretores pendentes ou vinculados a usuários inativos/não-comerciais — e o motor de SLA de primeiro contato (`HORAS_PRIMEIRO_CONTATO = 1` em `apps/api/src/comercial/sla.ts`), executado em `POST /api/v1/comercial/sla/processar` e automaticamente ao consultar `GET /api/v1/comercial/rodizio`.

## Entregas principais
- **Rodízio (`apps/api/src/comercial/rodizio.ts`):** `ordenarCorretoresRodizio`, `selecionarProximoCorretor` e `RodizioService.obterEstadoRodizio()` retornando regra, fila elegível, lista de inativos/pendentes e leads aguardando 1º contato.
- **SLA (`apps/api/src/comercial/sla.ts`):** `SlaService.processarVencidos()` com advisory lock transacional e `RELOGIO_TOKEN` injetado; redistribui apenas leads sem `data_primeiro_contato` após 1 h, grava `lead_reatribuicoes` (`origem: "sla"`), auditoria e novo prazo de 1 h.
- **API (`ComercialController`, `MANIFESTO_COMERCIAL`):** `GET /api/v1/comercial/rodizio` (`comercial.ler`) e `POST /api/v1/comercial/sla/processar` (`comercial.gerenciar`).

## Verificação
- `pnpm qualidade`: Biome, TypeScript, 100 testes (`test/unit/rodizio-sla.test.ts`, `test/integracao/0040_rodizio_sla.test.ts` com relógio determinístico e toda a suíte) e `check-no-float` aprovados.
