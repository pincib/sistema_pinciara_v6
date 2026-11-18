# Etapa 8.5 — Indicadores Agregados, Período e Benchmark

## Entrega Realizada
- Schema `IndicadoresQuerySchema` em `packages/shared/src/produtividade.schemas.ts` suportando `periodo` (`7d`, `30d`, `mes`, `12m`, `personalizado`), `de`, `ate` e `comparar` com validação em Zod.
- Helper `resolverPeriodoIndicador` em `apps/api/src/indicadores/periodo.helper.ts` calculando intervalos no fuso `America/Sao_Paulo` e o período anterior equivalente para comparação.
- Serviços SQL agregados em `apps/api/src/indicadores/` com resposta `{ series, categorias, total, periodo }` (e comparativo quando `comparar=true`):
  - `IndicadorFinanceiroService` (`indicador-financeiro.service.ts`) — cobranças, baixas líquidas de estorno, razão e repasses em pontos-base sem `float`.
  - `IndicadorComercialService` (`indicador-comercial.service.ts`) — leads, etapas do funil e follow-ups (com filtro opcional por `corretorPessoaId`).
  - `IndicadorAdministrativoService` (`indicador-administrativo.service.ts`) — imóveis, contratos vigentes/a vencer, vistorias, manutenções, seguros e placas.
  - `IndicadorInicioService` (`indicador-inicio.service.ts`) — resumo agregado inicial por perfil do usuário autenticado.
- Controller `IndicadoresController` e `IndicadoresModule` integrados ao `AppModule` via `MANIFESTO_INDICADORES` (`GET /indicadores/inicio` com `@SomenteSessao()` e `/indicadores/financeiro`, `/indicadores/comercial`, `/indicadores/administrativo` com `@SomenteGestor()`, além de `Cache-Control: no-store`).
- Teste de integração `apps/api/test/integracao/0053_indicadores.test.ts` validando cenário semeado com cálculo à mão (inadimplência `2000` pb, conversão `5000` pb, comparativo e coerência entre cobranças, razão, leads e contratos) e benchmark com `2.000` imóveis sintéticos abaixo de `300 ms`.
- Ajustada configuração de execução Vitest em `apps/api/vitest.config.ts` (`--max-opt=1 --no-concurrent-recompilation --no-concurrent-sparkplug` e `isolate: false`) e timeout de `tools/backup-restaurar.test.ts` para estabilizar a execução integral da suíte no Windows.

## Verificação
- `pnpm qualidade` executado e aprovado com código de saída `0`: `biome check .` (`394` arquivos), `typecheck`, `packages/shared` (`28` testes em `7` arquivos), `apps/api` (`77` testes em `63` arquivos), `apps/web` (`3` testes em `2` arquivos), `tools` (`7` testes em `4` arquivos) e `check-no-float` sem violações.
