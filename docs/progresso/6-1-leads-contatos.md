# Etapa 6.1 — Leads e contatos

## Resumo
Implementada a base do módulo Comercial (`ComercialModule` / `MANIFESTO_COMERCIAL`) com cadastro de leads completos e contatos parciais na tabela `leads` (`LE...`), associação N:N ordenada em `lead_imoveis`, coluna opcional `usuario_id` em `pessoa_corretor`, gatilho `DEFERRABLE INITIALLY DEFERRED` garantindo imóvel de interesse/portal/corretor no `COMMIT` para `tipo_registro = 'lead'`, métricas do funil excluindo `contato` e integração com busca global, exportações e lixeira.

## Entregas principais
- **Migração `0032_leads` (`apps/api/db/migrations/0032_leads.ts`):**
  - `pessoa_corretor.usuario_id` (`UNIQUE REFERENCES usuarios(id)`).
  - Tabelas `leads` e `lead_imoveis` com trigger `trg_leads_versao` e trigger `DEFERRABLE` `fn_validar_lead_completo()` (exige portal, corretor e ≥ 1 imóvel no `COMMIT` para leads ativos).
- **Schemas (`packages/shared/src/comercial.schemas.ts`):** `CriarLeadSchema`, `AtualizarLeadSchema`, `FiltroLeadsSchema` e normalização de telefone DDI 55 sem floats.
- **API (`apps/api/src/comercial/`):** `GET/POST /leads`, `GET/PATCH/DELETE /leads/:id`, `LeadProviders` (lixeira, busca `LE...` e exportação CSV/XLSX/PDF `leads`).

## Verificação
- `pnpm db:migrar`: migração `0032_leads` aplicada.
- `pnpm qualidade`: Biome, TypeScript, 95 testes (incluindo `test/integracao/0037_leads.test.ts` com validação `DEFERRABLE` no `COMMIT`, `contato` fora das métricas, bloqueio de telefone inválido, `CONFLITO_VERSAO`, lixeira/busca/exportação e paridade de rotas) e `check-no-float` aprovados.
