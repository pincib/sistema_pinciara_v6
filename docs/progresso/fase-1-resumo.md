# Resumo da Fase 1 — Núcleo e segurança

**Status:** Concluída (`1.1` a `1.8`) · **Data:** 2026-11-17

## Entregas consolidadas
1. **Usuários e credenciais (`1.1`, `0003_usuarios`)**: e-mail único case-insensitive, perfis fixos (`gestor`, `financeiro`, `administrativo`, `comercial`), senha em `argon2id` com verificação constante e `pnpm create-admin` (exige `--forcar` para segundo gestor).
2. **Sessão, login/logout e CSRF (`1.2`, `0004_sessoes`)**: cookie `HttpOnly; SameSite=Lax`, ID hashed em SHA-256, expiração em 12h, atualização de uso a cada 5 min, validação `timingSafeEqual` de `X-CSRF-Token`, bloqueio de rotas durante `trocar_senha` pendente e revogação ao desativar.
3. **Permissões e módulos (`1.3`, `0005_matriz_permissoes`, `1.7`)**: matriz editável perfil × módulo × ação, negação por padrão, hierarquia `gerenciar ⊃ escrever ⊃ ler`, proteção absoluta do gestor e dashboards exclusivos, mais endpoints HTTP `/modulos`.
4. **Auditoria imutável (`1.4`, `0006_auditoria`)**: tabela append-only bloqueada por triggers de linha e `TRUNCATE`, lock transacional para cadeia SHA-256 (`hash_anterior` + payload determinístico), mascaramento automático de CPF/CNPJ e omissão de segredos, `GET /auditoria` e CLI `pnpm verificar:auditoria`.
5. **Campos personalizados (`1.5`, `0007_campos_personalizados`)**: 8 tipos (`texto`, `numero_inteiro`, `dinheiro` apenas string de centavos, `percentual`, `data`, `selecao`, `booleano`, `arquivo`), schema Zod dinâmico e preservação de valores gravados após desativação.
6. **Listas e configuração de cadastros (`1.6`, `0008_listas_configuracoes`)**: `portais_origem`, `tipos_piso`, `tipos_imovel` (12 códigos) e matriz de obrigatoriedade com trava PRD dupla (serviço + `CHECK` no banco).
7. **Lixeira e busca global (`1.7`)**: arquitetura extensível por provedores registrados (`LixeiraService`, `BuscaService`), respeito a módulos/permissões/dono (anti-IDOR), mascaramento em resultados, `409 DEPENDENCIA` na exclusão definitiva, confirmação por contagem no esvaziamento e helpers `soft-delete.ts`.
8. **Backup e restauração local (`1.8`)**: `pnpm backup` e `pnpm restaurar` via `pg_dump`/`pg_restore` em formato custom, com recusa sobre banco não vazio sem `--forcar` e prova de igualdade de contagens em todas as tabelas.

## Verificação do portão M1 (`pnpm qualidade`)
- `biome check .`: 0 erros, 0 avisos
- `tsc --noEmit`: verde em `shared`, `api`, `web` e `tools`
- Testes: **55 passando** (`shared`: 24, `api`: 21, `web`: 3, `tools`: 7)
- `pnpm check:float`: zero violações
- Contrato de rotas (`01_brain_system.md` §11.3): 100% das rotas do núcleo declaradas e verificadas.
