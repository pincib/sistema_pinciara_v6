# Etapa 1.8 — Backup e restauração local

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 1.8"`

## O que foi feito
- Criada biblioteca `tools/backup-lib.ts` com suporte a `pg_dump` / `pg_restore` em formato custom (`-Fc`, `--no-owner`, `--no-privileges`) usando utilitário nativo no PATH ou fallback transparente via `docker exec -e PGPASSWORD -i` contra o container local `pinciara_v6_postgres` (sem passar senha em argumentos de linha de comando).
- Criados CLIs `tools/backup.ts` (`pnpm backup [arquivo]`, salvando em `var/backups/pinciara-YYYYMMDD-HHmmss.dump`) e `tools/restaurar.ts` (`pnpm restaurar <arquivo> [--forcar]`).
- Implementada trava de segurança que verifica se o schema `public` destino possui tabelas e recusa restauração sem `--forcar`.
- Adicionado teste automatizado em `tools/backup-restaurar.test.ts` criando bancos isolados, comparando contagens exatas de todas as tabelas `public` antes e depois da restauração, provando recusa sobre banco não vazio e sucesso com `--forcar`.

## Arquivos principais
- `tools/backup-lib.ts`, `tools/backup.ts`, `tools/restaurar.ts`, `tools/backup-restaurar.test.ts`
- `package.json` (`backup`, `restaurar`)

## Testes
- Unitários: 35 passando (`packages/shared`: 24, `apps/web`: 3, `apps/api/test/unit`: 2, `tools/`: 7 — contando `backup-restaurar.test.ts` integrando `pg_dump`/`pg_restore`)
- Contrato de rotas: 2 passando
- Integração API: 17 passando
- Total da suíte `pnpm qualidade`: **55 testes passando**, zero violações em lint, typecheck e `check-no-float`

## Decisões tomadas nesta etapa
- Como no Windows local o cliente `pg_dump`/`pg_restore` não precisa estar instalado no host quando o container Docker de desenvolvimento está ativo, o wrapper detecta automaticamente o binário local primeiro (Linux/CI/produção) e usa `docker exec -i pinciara_v6_postgres` para hosts locais (`localhost`/`127.0.0.1`).
- Nenhum envio ao Google Drive nesta etapa (P7 permanece para a Fase 12 / pós-deploy).

## Pendências e riscos
- Cópia automática de backups para armazenamento externo/Google Drive depende do primeiro deploy em produção (P7).

## Fora de escopo (não feito de propósito)
- Upload de backups na nuvem (P7 / Fase 12).
