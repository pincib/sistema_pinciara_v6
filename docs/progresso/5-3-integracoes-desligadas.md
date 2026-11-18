# Etapa 5.3 — Integrações desligadas

## Resumo
Definidas as interfaces de contrato das integrações externas (`GatewayBoletoPixPort`, `EmissorNfsePort`, `ProvedorWhatsappApiPort`, `ProvedorAssinaturaDigitalPort`, `PublicadorPortaisPort`) em `apps/api/src/integracoes/contratos.ts`, implementados os adaptadores desligados em `desligado.adapter.ts` retornando `status: "Desligado"` e `afirmaEnvio: false` sem nenhuma chamada de rede, e expostos os endpoints exclusivos do gestor (`GET /api/v1/integracoes` e `POST /api/v1/integracoes/:nome/teste` com HTTP `503 DESLIGADO`). WhatsApp nesta versão permanece apenas como link manual `wa.me` na fase Comercial.

## Entregas principais
- **Contratos e Adapters (`apps/api/src/integracoes/`):** `contratos.ts`, `desligado.adapter.ts` (`AdaptadoresDesligados`), zero tentativas de rede e zero afirmações falsas de envio/emissão/transmissão.
- **API (`IntegracoesModule`, `IntegracoesController`, `MANIFESTO_INTEGRACOES`):**
  - `GET /api/v1/integracoes` (`gestor`): lista os 5 adaptadores com status `"Desligado"` e motivo.
  - `POST /api/v1/integracoes/:nome/teste` (`gestor`): responde HTTP `503` com código `DESLIGADO`.

## Verificação
- `pnpm qualidade`: Biome, TypeScript, 94 testes (incluindo `test/integracao/0036_integracoes_desligadas.test.ts` comprovando `fetch` nunca chamado e ausência textual de `enviado`/`emitido`/`transmitido`) e `check-no-float` aprovados.
