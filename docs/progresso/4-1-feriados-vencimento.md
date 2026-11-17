# Etapa 4.1 — Feriados e vencimento

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 4.1"`

## O que foi feito
- Criada migração `0020_feriados_irrf.ts` com tabela `public.feriados` (`nacional`, `estadual`, `municipal`) e estrutura inicial vazia `public.irrf_faixas` (a ser populada na etapa 4.8).
- Criado gerador público de carga inicial em `apps/api/db/seeds/feriados.ts` cobrindo feriados nacionais fixos (incluindo Consciência Negra 20/11), feriados móveis calculados pelo algoritmo de Meeus (Carnaval, Sexta-Feira Santa, Corpus Christi), São Jorge RJ (23/04), São João Batista de Niterói (24/06) e Aniversário de Niterói (22/11) para 2024–2028.
- Criado módulo `FinanceiroModule` (`financeiro.manifesto.ts`) com `FeriadosRepository`, `FeriadosService` e `FeriadosController`:
  - `GET /api/v1/financeiro/feriados?ano=` — consulta feriados carregados.
  - `PUT /api/v1/financeiro/feriados` — substitui/atualiza feriados (exige `financeiro.gerenciar`) com auditoria.
  - Métodos reutilizáveis `calcularVencimentoEfetivoDb` (regra dias 29–31 → último dia sem antecipar; fds/feriado → próximo dia útil via `@pinciara/shared`) e `somarDiasUteisDb`.

## Arquivos principais
- `packages/shared/src/financeiro.schemas.ts` e `packages/shared/src/index.ts`
- `apps/api/db/seeds/feriados.ts`
- `apps/api/db/migrations/0020_feriados_irrf.ts` e `apps/api/db/types.ts`
- `apps/api/src/financeiro/` (`financeiro.manifesto.ts`, `financeiro.module.ts`, `feriados/feriados.repository.ts`, `feriados/feriados.service.ts`, `feriados/feriados.controller.ts`)
- `apps/api/src/app.module.ts`
- `apps/api/test/integracao/0022_feriados_vencimento.test.ts`

## Testes
- Integração `0022_feriados_vencimento.test.ts`: carga inicial nacional/RJ/Niterói, dia 31/jan útil mantendo 31/jan, dia 30 em fevereiro ajustando para 28/29 sem antecipar, sábado dia 7 avançando para segunda e salto de feriados nacionais e municipais + `PUT /financeiro/feriados`.
- Comandos rodados: `pnpm db:migrar`, `pnpm qualidade` → **73 testes passando**, zero violações.

## Decisões tomadas nesta etapa
- `db/seeds/feriados.ts` usa apenas `import type` de `@pinciara/shared` e manipulação UTC local para rodar diretamente sob o loader ESM nativo de Node v24 em `pnpm db:migrar`.

## Pendências e riscos
- Nenhuma pendência bloqueante.

## Fora de escopo (não feito de propósito)
- Geração mensal de cobranças (4.2) e tabela de IRRF (4.8).
