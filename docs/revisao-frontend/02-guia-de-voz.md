# Guia de Voz — Plataforma Pinciara v6 (Etapa 2)

Baseado em `docs/v6/03_context.md` §3.7 e §11 e nas decisões registradas em `decisoes-do-usuario.md`.

1. **Idioma e tom:** português do Brasil, direto e **impessoal** em toda a interface ("Informe e-mail e senha", "O contato pelo WhatsApp foi realizado?").
2. **Botões:** verbo no imperativo + objeto quando não evidente no contexto imediato ("Registrar baixa", "Salvar contrato", "Abrir chamado", "Copiar senha").
3. **Pontuação:** sem exclamação, sem emoji ou símbolo decorativo, sem "Ops", sem travessão longo (`—`) como separador de frase de interface (usar `:`, `·` ou nova linha), sem reticências desnecessárias e sem seta ASCII (`->`).
4. **Capitalização:** Sentence case em português (apenas a primeira palavra e nomes próprios em maiúscula: "Listas e cadastros", "A fazer", "Prontuário e aditivos").
5. **Subtítulos:** manter apenas quando acrescentam informação que o título não diz; remover subtítulos que listam abas, funcionalidades ou tecnologia.
6. **Erros e vazios:**
   - Erro informa o que aconteceu e o próximo passo.
   - Estado vazio informa o que falta e oferece a ação correspondente quando aplicável.
   - Confirmação cita o objeto afetado ("Isto apaga o imóvel AP00042: vai para a lixeira").
7. **Formatação:** datas `dd/mm/aaaa`, dinheiro `R$ 1.500,00`, "e-mail" com hífen, `m²` com sobrescrito.
8. **Vocabulário:** zero código interno (`P2`, `P10`, `P11`, `PRD`, `etapa 10.x`) e zero jargão técnico de desenvolvimento (`Tiptap`, `ICS`, `backend`, `no servidor`, `in-app`, `append-only`, `dry-run`, `inline`, `idempotente`, `shell`, `pipeline`). Termos de negócio seguem o glossário de `03` §11 (`competência`, `baixa`, `estorno`, `repasse`, `taxa de administração`, `rescisão`, `reajuste`, `caução`, `disponível`).
