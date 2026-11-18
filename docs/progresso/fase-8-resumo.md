# Resumo da Fase 8 — Produtividade e Indicadores (`M8` / `M9`)

## Módulos e Migrações Entregues
- **8.1 Kanban (`0042_kanban.ts`):** quadros e colunas configuráveis, cartões ordenados por posição fracionária `bigint` em passos de `1_000_000_000n` (atualização de 1 linha por movimento e renumeração automática da coluna excluindo o cartão movido), trava otimista `versao` (`409`), obrigatoriedade de motivo em coluna configurada (`perdido`) e `imovel_id ON DELETE SET NULL`.
- **8.2 Agenda e feed `.ics` (`0043_agenda.ts`):** eventos privados/públicos/perfis/pessoas com participante, verificação de `produtividade.gerenciar` para atribuir evento a outro usuário, edição de recorrência nos escopos `so_esta` e `esta_e_seguintes`, geração de token SHA-256 com rotação/revogação e feed público `GET /agenda/feed/:token.ics` RFC 5545 em CRLF + UTC.
- **8.3 Notas hierárquicas (`0044_notas.ts`):** árvore de notas com JSON Tiptap validado pelo `TiptapDocSchema`, histórico append-only `nota_versoes` sem cascata de usuário e integração com lixeira preservando filhos explicitamente arquivados na restauração do pai.
- **8.4 Tabelas livres (`0045_tabelas_livres.ts`):** esquemas dinâmicos tipados (`texto`, `inteiro`, `dinheiro` sem `float`, `booleano`, `data`, `selecao`), preservação dos valores após remoção de coluna até purga pelo gestor, importação CSV em 2 etapas (`previa` e `gravar`) e exportação RFC 4180 com `;`.
- **8.5 Indicadores agregados (`indicadores/`):** consultas SQL agregadas por período (`7d`, `30d`, `mes`, `12m`, `personalizado`) com comparativo anterior, métricas financeiras/comerciais/administrativas em pontos-base e centavos e benchmark com `2.000` imóveis abaixo de `300 ms`.
- **8.6 Autorização dos indicadores:** endpoints completos (`/financeiro`, `/comercial`, `/administrativo`) restritos ao gestor (`403 SEM_PERMISSAO`), `/indicadores/inicio` adaptado ao perfil e carteira do corretor (expandindo quando `comercial.gerenciar` habilitado na matriz).

## Qualidade e Testes
- Cobertura TDD adicionada em `0049_kanban.test.ts` a `0054_indicadores_autorizacao.test.ts` + declarações em `MANIFESTO_PRODUTIVIDADE` e `MANIFESTO_INDICADORES`.
- Última execução completa de `pnpm qualidade` após 8.6: `116` testes passando (`shared` `28` + `api` `78` em `64` arquivos + `web` `3` + `tools` `7`) e `check-no-float` limpo.
