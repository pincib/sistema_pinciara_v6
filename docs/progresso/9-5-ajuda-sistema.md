# Etapa 9.5 — Ajuda Dentro do Sistema

## Entrega Realizada
- Criada migração `apps/api/db/migrations/0048_ajuda.ts` (`ajuda_marcas` com chave primária composta `(usuario_id, bloco)`) e tipo `AjudaMarcasTabela` em `apps/api/db/types.ts`.
- Criado `AjudaModule` (`MANIFESTO_AJUDA`, `AjudaController`, `AjudaService`, `ajuda.conteudo.ts`) registrado em `AppModule` e integrando `FinanceiroModule`:
  - `GET /ajuda/guia` (`@SomenteSessao()`): guia completo em 6 blocos do contrato ao repasse com marcação individual de visualização por usuário, glossário completo com os 13 termos exigidos (`caucao`, `reajuste`, `multa`, `juros`, `competencia`, `baixa`, `estorno`, `repasse`, `taxa_administracao`, `conciliacao`, `razao`, `fechamento`, `centavos`) contendo `"regra a definir"` explicitamente nos pontos pendentes (`P1`, `P2`, `P11`, `P12`) e exemplo numérico vivo calculado diretamente por `calcularAluguelProRataCompetencia`, `calcularEncargos`, `calcularDistribuicaoRepasse`, `IrrfService.calcularIrrf` e `formatarReais`.
  - `PUT /ajuda/marcas/:bloco` (`@SomenteSessao()`): registra `"já vi"` por bloco e usuário de forma isolada.
- Teste TDD em `apps/api/test/integracao/0059_ajuda_guia.test.ts`.

## Verificação
- `pnpm db:migrar` aplicou `0048_ajuda`.
- `pnpm qualidade` aprovado com código `0`: `biome check .` (`421` arquivos), `typecheck`, `121` testes passando (`packages/shared` `28`, `apps/api` `83` em `69` arquivos, `apps/web` `3`, `tools` `7`) e `check-no-float` sem violações.
