# Etapa 9.3 — Quadro de Placas em Negócios

## Entrega Realizada
- Adicionado método `listarAtivasQuadro` em `PlacasRepository` (`apps/api/src/placas/placas.repository.ts`) e `obterQuadro` em `PlacasService` (`apps/api/src/placas/placas.service.ts`), reutilizando diretamente `listarMinimos`, `mover`, regras de vínculo com imóvel e trava otimista `versao` do módulo `placas`.
- Integrado `PlacasModule` em `NegociosModule` (`apps/api/src/negocios/negocios.module.ts`) e expostos em `NegociosController` + declarados em `MANIFESTO_NEGOCIOS`:
  - `GET /negocios/placas/quadro` (`placas.ler`): 5 colunas (`minimo`, `estoque`, `a_fazer`, `utilizadas`, `manutencao`), contadores exatos e cálculo de `faltas` por `(material, altura_cm, comprimento_cm)`.
  - `POST /negocios/placas/:id/mover` (`placas.escrever`): alias direto de `PlacasService.mover`, exigindo `imovelId` em `utilizada`, soltando o imóvel ao sair de `utilizada`, gravando histórico em `placa_movimentos` e validando `409 CONFLITO_VERSAO`.
- Teste TDD em `apps/api/test/integracao/0057_negocios_placas.test.ts`.

## Verificação
- `pnpm qualidade` aprovado com código `0`: `biome check .` (`407` arquivos), `typecheck`, `119` testes passando (`packages/shared` `28`, `apps/api` `81` em `67` arquivos, `apps/web` `3`, `tools` `7`) e `check-no-float` sem violações.
