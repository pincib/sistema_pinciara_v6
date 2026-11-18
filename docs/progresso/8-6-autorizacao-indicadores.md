# Etapa 8.6 — Autorização dos Indicadores por Perfil

## Entrega Realizada
- Atualizado `IndicadorInicioService` (`apps/api/src/indicadores/indicador-inicio.service.ts`) para consultar `PermissoesService.temPermissao(perfil, "comercial", "gerenciar")` no fluxo do perfil `comercial`:
  - Sem permissão `comercial.gerenciar`, o usuário `comercial` enxerga apenas os próprios leads e follow-ups (além da agenda de hoje do próprio usuário).
  - Com `comercial.gerenciar` concedida na matriz de permissões, o painel `/indicadores/inicio` passa a refletir todos os leads e follow-ups mantendo a agenda individual.
- Mantida a restrição estrita `@SomenteGestor()` em `GET /indicadores/financeiro`, `GET /indicadores/comercial` e `GET /indicadores/administrativo`, garantindo `403 SEM_PERMISSAO` para os perfis `financeiro`, `administrativo` e `comercial` mesmo que haja alteração manual na matriz de permissões.
- Criado teste de integração TDD `apps/api/test/integracao/0054_indicadores_autorizacao.test.ts` validando a matriz completa perfil × endpoint (`gestor`, `financeiro`, `administrativo`, `comercial`), bloqueio `403`, isolamento por carteira comercial e ampliação controlada por `comercial.gerenciar`.

## Verificação
- `pnpm qualidade` executado e aprovado com código de saída `0`: `biome check .` (`395` arquivos), `typecheck`, `116` testes passando (`packages/shared` `28`, `apps/api` `78` em `64` arquivos, `apps/web` `3`, `tools` `7`) e `check-no-float` sem violações.
