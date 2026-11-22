# Etapa 6 — Testes [Review]

**Resumo:** Suíte ampla e sólida: 60 testes de integração contra PostgreSQL real (`apps/api/test/integracao/0001..0059`), 8 unitários de API, 16 de frontend, 7 de `packages/shared`, 4 de `tools/`, 14 specs E2E mockados (`e2e/`) e 1 spec E2E real contra API+Postgres (`e2e-reais/fluxos-criticos.spec.ts`). Nenhum teste tem menos de 2 `expect(...)`, banco real é usado na integração (sem mocks de DB) e os dados são sintéticos.

## Achados

### A-6.1 — Teste automatizado de migração do zero com diff de schema (`pg_dump --schema-only`) ausente
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `package.json:10-24`, `tools/`, `docs/v6/01_brain_system.md:973`
- **O que está errado:** `01` §12 exige gate que migra do zero e compara `pg_dump --schema-only` com instalação atualizada incrementalmente. Esse script/teste não existe.
- **Cenário de falha:** Divergência entre banco migrado do zero e banco atualizado incrementalmente não é detectada automaticamente.
- **Evidência:** `package.json:10-24` e `tools/` não contêm esse gate.
- **Spec:** `01_brain_system.md` §12.
- **Como corrigir (não aplicar):** Adicionar script de verificação de schema em `tools/` e ligar no CI.
- **Esforço:** P

### A-6.2 — `rotas-permissoes.test.ts` valida apenas metadados, não a matriz HTTP `perfil × rota`
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `apps/api/test/contratos-rotas/rotas-permissoes.test.ts:21-41`
- **O que está errado:** Verifica apenas presença de decorators (`@Permissao`/`@Publica`), mas ainda não existe o teste HTTP da etapa `11.3` (`[ ]` no roadmap) percorrendo toda rota GET com perfis diferentes.
- **Cenário de falha:** Regressão de 403/500 em rota específica para um perfil não é pega por varredura automática.
- **Evidência:** `rotas-permissoes.test.ts:21-41` vs `docs/v6/02_roadmap.md:539-541`.
- **Spec:** `01_brain_system.md` §12; `02_roadmap.md` 11.3.
- **Como corrigir (não aplicar):** Implementar a etapa `11.3` do roadmap.
- **Esforço:** M

### A-6.3 — `e2e/acessibilidade-rotas.spec.ts` não versionado (etapa 11.2 aberta)
- **Severidade:** Baixo
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `e2e/acessibilidade-rotas.spec.ts` (untracked)
- **O que está errado:** O spec de acessibilidade (28 rotas + `/login`, `/design`, `/design/shell` em `light` e `dark`, com `AxeBuilder`, foco por `Tab` e overflow horizontal em `1280x800`) está pronto no disco, mas untracked e sem fechamento da etapa `11.2`. *(Nota: ausência de `375px` é intencional conforme decisão C3 de `docs/pendencias.md` — desktop apenas ≥ 1280px.)*
- **Cenário de falha:** Spec não roda no CI nem está protegido no Git.
- **Evidência:** `git status --short`, `e2e/acessibilidade-rotas.spec.ts:553-632`.
- **Spec:** `02_roadmap.md` 11.2; `docs/pendencias.md` C3.
- **Como corrigir (não aplicar):** Finalizar aceite da etapa `11.2` e commitar.
- **Esforço:** P

### A-6.4 — Testes de propriedade (`fast-check`) para cotas/rateio/IPTU ausentes
- **Severidade:** Baixo
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `packages/shared/src/*.test.ts`, `package.json`
- **O que está errado:** `fast-check` (citado como opcional/recomendado em `01` §12) não está instalado; cotas, rateio e parcelamento são testados apenas com exemplos fixos.
- **Cenário de falha:** Caso de borda raro em distribuição de centavos não coberto pelos exemplos fixos.
- **Evidência:** `package.json` sem `fast-check`.
- **Spec:** `01_brain_system.md` §12.
- **Como corrigir (não aplicar):** Opcional — adicionar testes de propriedade para `dividirPorCotas` e `parcelar`.
- **Esforço:** P

## O que está bom
- Testes de segurança de `01` §12 presentes: IDOR de lead (`0043_visibilidade_corretor.test.ts:39`), anexo sem dono/magic bytes (`0013_anexos.test.ts:44,174`), busca sem CPF completo (`0009_lixeira_busca.test.ts:55,303-308`), CSRF e sessão expirada (`0004_sessoes_auth.test.ts:49,106-121`).
- Triggers SQL testados diretamente contra Postgres real (ex.: `0027_razao.test.ts:29-42`).
- Isolamento garantido (`fileParallelism: false`, `maxWorkers: 1` em `vitest.config.ts:13-15` e `playwright.reais.config.ts:5-6`).
- E2E real (`e2e-reais/fluxos-criticos.spec.ts`) cobre todos os fluxos de `11.1` contra API+Postgres reais.

## Arquivos lidos
`vitest.config.ts`, `playwright.config.ts`, `playwright.reais.config.ts`, `e2e-reais/fluxos-criticos.spec.ts`, `e2e/acessibilidade-rotas.spec.ts`, `rotas-permissoes.test.ts`, `0027_razao.test.ts`, e varredura das suítes de integração/unitários/E2E.
