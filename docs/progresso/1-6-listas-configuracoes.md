# Etapa 1.6 — Listas do sistema e configuração de cadastros

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 1.6"`

## O que foi feito
- Criada migração `0008_listas_configuracoes.ts` com tabelas `public.listas_sistema` e `public.configuracoes_cadastros`.
- Carregados os valores iniciais de `portais_origem` (ZAP, Viva Real, OLX, Site, Indicação, Outro), `tipos_piso` (Porcelanato, Cerâmica, Madeira, Laminado, Cimento queimado, Outro) e `tipos_imovel` (12 códigos: `LO`, `AC`, `TE`, `CA`, `AP`, `FL`, `CO`, `GA`, `SA`, `CH`, `PR`, `IL`).
- Carregada a matriz inicial de campos obrigatórios (`travado_prd = true`) e opcionais (`travado_prd = false`) conforme PRD §6, com constraints no Postgres (`chk_config_cadastros_prd` e `chk_config_cadastros_ativo_obrigatorio`) garantindo integridade mesmo fora da API.
- Implementados `ListasRepository`, `ListasService`, `ListasController` (`GET/POST/PATCH /listas/:lista`) e `ConfiguracoesCadastrosRepository`, `ConfiguracoesCadastrosService`, `ConfiguracoesCadastrosController` (`GET/PUT /configuracoes/cadastros`), ambos auditados em transação.
- Configurado `isolate: false` e `maxWorkers: 1` em `apps/api/vitest.config.ts` para reutilizar bindings nativos (`@swc/core` e `argon2`) entre arquivos em execução serial no Windows.

## Arquivos principais
- `apps/api/db/migrations/0008_listas_configuracoes.ts` e `apps/api/db/types.ts`
- `packages/shared/src/listas-configuracoes.ts` e `index.ts`
- `apps/api/src/nucleo/listas-configuracoes/` (`listas.{repository,service,controller}.ts`, `configuracoes-cadastros.{repository,service,controller}.ts`)
- `apps/api/src/nucleo/nucleo.module.ts`, `apps/api/src/app.module.ts`, `apps/api/vitest.config.ts`
- `apps/api/test/integracao/0008_listas_configuracoes.test.ts`

## Testes
- Unitários: 35 passando (`packages/shared`: 24, `apps/web`: 3, `apps/api/test/unit`: 2, `tools/`: 6)
- Contrato de rotas: 2 passando
- Integração: 16 passando contra `pinciara_test` (`0001`–`0008`)
- Comandos rodados: `pnpm db:migrar`, `pnpm qualidade` → todos verdes

## Decisões tomadas nesta etapa
- A trava de campos obrigatórios do PRD está dupla: regra explícita no serviço (`REGRA_NEGOCIO`) e `CHECK` constraint no Postgres para evitar violação via SQL.

## Pendências e riscos
- Nenhuma pendência bloqueante; os endpoints `/modulos` de gerenciamento HTTP serão verificados antes do encerramento da Fase 1 (junto com lixeira/busca ou etapa dedicada antes da Fase 2).

## Fora de escopo (não feito de propósito)
- Lixeira e busca global (etapa 1.7) e backup local (etapa 1.8).
