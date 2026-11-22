# Rastros no repositório — Etapa 6

Relatório somente leitura dos itens de histórico e documentos de processo (sem reescrita de histórico nem edição de `docs/v6/` ou `docs/pendencias.md`).

## 1. Mensagens de commit fora do padrão `etapa <id>: <título>`

- Todos os commits das fases 0 a 11 seguem `etapa <id>: <título>`.
- Exceções esperadas desta branch (`refino-frontend`): commits `refino <n>: <título>`.
- **Ação:** nenhuma necessária.

## 2. Trailers de coautoria automática (`Co-Authored-By`)

- `git log --grep="Co-Authored-By"` retornou **0 ocorrências**.
- **Ação:** nenhuma necessária.

## 3. Documentos de processo escritos para agente no repositório

Os seguintes arquivos contêm instruções de processo ou referências a ferramentas de agente:
- `docs/v6/04_prompt_orquestrador.md` (prompt orquestrador `/goal` e lista de skills)
- `docs/pendencias.md` (nota `C9` mencionando skills de estilo invocadas no comando `/goal`)
- `docs/prompts/05_prompt_code_review_audit.md`, `docs/prompts/06_prompt_refino_frontend.md`, `docs/prompts/correcao-auditoria.md`
- `docs/revisao/` (relatórios de auditoria anteriores, já commitados em `refino 0: estado inicial`)

Decisão pendente para o usuário: manter no repositório privado como registro histórico do projeto, mover para pasta separada fora do repo, ou remover em um commit dedicado posterior.
