# Etapa 9.2 — WhatsApp do Proprietário e Modelo Bimestral

## Entrega Realizada
- Integrado `ComercialModule` em `NegociosModule` (`apps/api/src/negocios/negocios.module.ts`) reutilizando `ModelosMensagemService`, `montarLinkWaMe`, `renderizarModeloMensagem`, `QueryWhatsappLeadSchema` e `AtualizarModeloMensagemSchema`.
- Adicionados e declarados em `MANIFESTO_NEGOCIOS` (`apps/api/src/negocios/negocios.manifesto.ts`) os 4 endpoints em `NegociosController` + `AtualizacaoBimestralService`:
  - `GET /negocios/atualizacao/proprietarios/:id/whatsapp` (`negocios.ler`): gera link `https://wa.me/...?text=...` codificado via `encodeURIComponent`, com DDI `55` padrão e DDI/DDD editáveis via query, renderizando o modelo `atualizacao_bimestral` com `{{nome}}`.
  - `POST /negocios/atualizacao/proprietarios/:id/whatsapp/registro` (`negocios.escrever`): registra contato em `negocios_contatos` (`canal: "whatsapp"`) com auditoria `"criar"` sem mover o cartão automaticamente, retornando `sugestao_mover` para `"contatado"` quando estiver em `"atualizar"`.
  - `GET /negocios/modelos/atualizacao-bimestral` (`negocios.ler`) e `PUT /negocios/modelos/atualizacao-bimestral` (`negocios.gerenciar`): versionamento do template `atualizacao_bimestral` com autor e suporte a `restaurar_original: true`.
- Teste TDD em `apps/api/test/integracao/0056_negocios_whatsapp.test.ts`.

## Verificação
- `pnpm qualidade` aprovado com código `0`: `biome check .` (`406` arquivos), `typecheck`, `118` testes passando (`packages/shared` `28`, `apps/api` `80` em `66` arquivos, `apps/web` `3`, `tools` `7`) e `check-no-float` sem violações.
