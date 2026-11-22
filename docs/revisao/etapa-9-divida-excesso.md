# Etapa 9 — Dívida Técnica, Excesso e Código Morto [Review]

## Achados

### A-9.1 — `README.md` desatualizado em relação ao frontend implementado (H17)
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `README.md:76-81`
- **O que está errado:** O `README.md` afirma que `/` é apenas a página base inicial e que as telas operacionais (10.2 a 10.14) "estão em construção", quando `apps/web/src` já possui 28 páginas (`*Page.tsx`) implementadas.
- **Cenário de falha:** Desenvolvedor ou auditor novo segue o README e assume estado desatualizado do sistema.
- **Evidência:** `README.md:76-81` vs 28 arquivos `*Page.tsx` em `apps/web/src/`.
- **Spec:** `02_roadmap.md` Fase 10.
- **Como corrigir (não aplicar):** Atualizar a seção de status e rotas no `README.md`.
- **Esforço:** P

### A-9.2 — Dependência não utilizada no frontend (`@dnd-kit/sortable`)
- **Severidade:** Baixo
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `apps/web/package.json:15`
- **O que está errado:** `@dnd-kit/sortable` está declarada nas dependências mas tem zero imports em `apps/web/src` (apenas `@dnd-kit/core` é utilizado).
- **Cenário de falha:** Dependência morta no lockfile e na superfície de auditoria de segurança.
- **Evidência:** Busca por `@dnd-kit/sortable` em `apps/web/src` retorna 0 ocorrências.
- **Spec:** Sem regra escrita.
- **Como corrigir (não aplicar):** Remover `@dnd-kit/sortable` de `apps/web/package.json`.
- **Esforço:** P

### A-9.3 — Casts `as unknown as` pontuais (8 ocorrências)
- **Severidade:** Baixo
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `apps/api/src/app.factory.ts:12`, `apps/api/src/comercial/leads/leads.repository.ts:289,686`, `apps/api/src/produtividade/notas/notas.service.ts:119,176`, `apps/api/test/integracao/0016_exportacoes.test.ts:149`, `apps/web/src/cadastros/ImovelFichaPage.tsx:108,113`
- **O que está errado:** Uso de `as unknown as` contornando tipagem (especialmente nos retornos de API em `ImovelFichaPage.tsx` e serialização JSONB em `leads.repository.ts`).
- **Cenário de falha:** Mudança de contrato de API ou schema JSONB passa silenciosamente pelo `tsc`.
- **Evidência:** 8 ocorrências mapeadas acima.
- **Spec:** Sem regra escrita.
- **Como corrigir (não aplicar):** Tipar explicitamente os retornos do cliente HTTP em `cadastrosApi` e os payloads JSONB do Kysely.
- **Esforço:** P

## Inventário de higiene e dívida
- `shortcut:`: **0**
- `TODO` / `FIXME`: **0**
- `@ts-ignore` / `@ts-expect-error`: **0**
- `: any` / `as any`: **0**
- `biome-ignore`: **3** (todos justificados por WAI-ARIA/WCAG em `Arvore.tsx:81`, `KanbanBase.tsx:35`, `KanbanDnd.tsx:215`).
- **Abstrações com 1 implementação:** Praticamente ausentes. Todas as classes `implements` na API são contratos do NestJS, exceto `ArmazenamentoAnexos` (porta justificada com 2 implementações).
- **Estimativa do que pode ser deletado:** Muito baixa — código já enxuto. Remoção segura imediata: `@dnd-kit/sortable` (`apps/web/package.json:15`) e resíduo `to_regclass('public.repasses')` (detalhado na Etapa 5 / H12).

## Arquivos lidos
`package.json`, `apps/api/package.json`, `apps/web/package.json`, `packages/shared/package.json`, `README.md`, `apps/api/src/app.factory.ts`, `apps/web/src/cadastros/ImovelFichaPage.tsx`.
