# Etapa 7.3 — Seguros (Vigência, Sinistros e Alerta D-30)

## Entrega Realizada
- Criada migração `apps/api/db/migrations/0039_seguros.ts` (`seguros` com código `SE...` e `CHECK (vigencia_fim > vigencia_inicio)`; `seguro_sinistros` ligado por `seguro_id`) e atualizados os tipos em `apps/api/db/types.ts`.
- Adicionados schemas `CriarSeguroSchema`, `AtualizarSeguroSchema`, `FiltroSegurosSchema`, `SegurosAVencerQuerySchema`, `CriarSinistroSeguroSchema`, `RenovarSeguroSchema` e `CancelarSeguroSchema` em `packages/shared/src/operacoes.schemas.ts`.
- Implementados `SegurosRepository`, `SegurosService` e `SegurosController` em `apps/api/src/operacoes/seguros/` e registradas as rotas em `MANIFESTO_OPERACOES` e `OperacoesModule`:
  - Vínculo opcional com contrato validado contra o mesmo `imovel_id` (`422 REGRA_NEGOCIO` se divergir).
  - `GET /seguros/a-vencer?dias=30` consulta apólices ativas vencendo na janela a partir de `RELOGIO_TOKEN`.
  - `POST /seguros/:id/sinistros` bloqueia apólices canceladas e ocorrências fora de `[vigencia_inicio, vigencia_fim]`.
  - `POST /seguros/:id/renovar` e `POST /seguros/:id/cancelar` com registro completo em auditoria.
- Teste de integração TDD em `apps/api/test/integracao/0046_seguros.test.ts`.

## Verificação
- `pnpm db:migrar` aplicou `0039_seguros`.
- `pnpm qualidade` passou com saída `0`: `packages/shared` (28), `apps/api` (70 em 56 arquivos), `apps/web` (3), `tools` (7) e `check-no-float`.
