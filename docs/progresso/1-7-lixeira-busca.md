# Etapa 1.7 — Lixeira, busca global e gestão de módulos

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 1.7"`

## O que foi feito
- Criado padrão compartilhado de remoção lógica em `apps/api/src/shared-kernel/soft-delete.ts` (`marcarComoDeletado`, `restaurarRegistroDeletado`, `purgarRegistroDefinitivo`, `contarDeletadosTabela` com validação estrita do identificador da tabela).
- Implementados `LixeiraService` (registro extensível por entidade via `ProvedorLixeiraEntidade`) e `LixeiraController`: `GET /lixeira`, `POST /lixeira/:entidade/:id/restaurar`, `DELETE /lixeira/:entidade/:id` (bloqueando com `409 DEPENDENCIA` quando houver vínculo), `POST /lixeira/esvaziar` (exigindo `nucleo.gerenciar` e confirmação exata de contagem).
- Implementados `BuscaService` (extensível por `ProvedorBuscaEntidade`) e `BuscaController` (`GET /busca?q=`), respeitando módulos ativos, permissões por módulo, filtro por dono/ownership, ordenação priorizando código exato (`AP00042`) e mascaramento garantido de CPF/CNPJ via `mascararCpfCnpj` e `mascararCpfsCnpjsEmTexto`.
- Implementado `UsuarioLixeiraBuscaProvider` como primeiro provedor real no módulo `nucleo`.
- Exposto `ModulosController` (`GET /modulos`, `POST /modulos/:nome/ativar`, `POST /modulos/:nome/desativar`) com auditoria transacional.

## Arquivos principais
- `packages/shared/src/lixeira-busca.ts`, `mascaramento.ts`, `index.ts`
- `apps/api/src/shared-kernel/soft-delete.ts`
- `apps/api/src/nucleo/lixeira/` (`lixeira.registry.ts`, `lixeira.controller.ts`)
- `apps/api/src/nucleo/busca/` (`busca.service.ts`, `busca.controller.ts`)
- `apps/api/src/nucleo/modulos.controller.ts`
- `apps/api/src/nucleo/usuarios/usuario-lixeira-busca.provider.ts`
- `apps/api/src/nucleo/nucleo.module.ts` e `apps/api/src/app.module.ts`
- `apps/api/test/integracao/0009_lixeira_busca.test.ts`

## Testes
- Unitários: 35 passando (`packages/shared`: 24, `apps/web`: 3, `apps/api/test/unit`: 2, `tools/`: 6)
- Contrato de rotas: 2 passando (todas as rotas de `nucleo` §11.3 declaradas)
- Integração: 17 passando contra `pinciara_test` (`0001`–`0009`), validando remoção lógica, ocultação na busca, restauração, bloqueio por dependência, confirmação por contagem, IDOR e mascaramento de CPF
- Comandos rodados: `pnpm qualidade` → verde

## Decisões tomadas nesta etapa
- Adotado padrão de registry (`LixeiraService` e `BuscaService`) desacoplado para que módulos das Fases 2–8 pluguem suas entidades no `onModuleInit` sem acoplamento circular no `nucleo`.
- Registrado em `03_context.md` §12.3 que leads são visíveis para quem tem `comercial.ler`; o suporte nativo a filtro por dono/ownership foi implementado em ambos os serviços para entidades e ações restritas (como lixeira de usuário/dono e provedores com restrição de autoria).

## Pendências e riscos
- Job automático de expurgo da lixeira (> 90 dias) permanece agendado para a Fase 9 (`9.x`).

## Fora de escopo (não feito de propósito)
- Backup e restauração local (`pg_dump`/`pg_restore`) — etapa 1.8.
