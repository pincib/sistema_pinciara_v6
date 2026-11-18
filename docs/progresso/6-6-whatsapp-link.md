# Etapa 6.6 — WhatsApp por link (sem envio)

## Resumo
Implementada a geração de links `wa.me` (`apps/api/src/comercial/whatsapp.ts`) com normalização numérica e DDI `55` (sem envio automático), modelos versionados em `modelos_mensagem` e `modelos_mensagem_versoes` (`0036_modelos_mensagem`), restauração do `texto_original`, edição versionada (`GET/PUT /comercial/modelos/followup`), `GET /leads/:id/whatsapp` com codificação UTF-8 completa e `POST /leads/:id/whatsapp/registro` registrando interação e retornando sugestão de follow-up.

## Entregas principais
- **Migração `0036_modelos_mensagem` (`apps/api/db/migrations/0036_modelos_mensagem.ts`):** cria `modelos_mensagem` e `modelos_mensagem_versoes` com carga inicial de `followup_lead` e `atualizacao_bimestral` (pronto para reuso na fase Negócios).
- **WhatsApp e Modelos (`whatsapp.ts`, `modelos-mensagem.service.ts`):** `formatarTelefoneWaMe`, `renderizarModeloMensagem`, `montarLinkWaMe` e `ModelosMensagemService`.
- **API (`LeadsController`, `ComercialController`, `MANIFESTO_COMERCIAL`):** `GET /api/v1/leads/:id/whatsapp`, `POST /api/v1/leads/:id/whatsapp/registro`, `GET/PUT /api/v1/comercial/modelos/followup`.

## Verificação
- `pnpm db:migrar`: `0036_modelos_mensagem` aplicada.
- `pnpm qualidade`: Biome, TypeScript, 103 testes (`test/unit/whatsapp-link.test.ts`, `test/integracao/0042_whatsapp_modelos.test.ts` e toda a suíte) e `check-no-float` aprovados.
