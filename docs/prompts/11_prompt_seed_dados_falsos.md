# 11 — Prompt de seed de dados falsos (massa de estresse) — Plataforma Pinciara v6

Crie um script CLI idempotente de seed (`pnpm seed`) para popular o sistema com dados fictícios em volume de teste de estresse, permitindo visualizar e testar todos os módulos funcionando.

## 1. Skills e Subagentes recomendados
- **Skills:** leia `ponytail` e `surgical-patch`.
- **Subagentes:**
  - `research`: mapear o schema do banco, ordem de dependências entre tabelas (FKs), regras de validação (CPF/CNPJ, dinheiro sem float) e scripts existentes em `package.json`.

## 2. Regras e restrições
- **Trava de segurança obrigatória:** aborte imediatamente com erro se `NODE_ENV === 'production'`.
- **Idempotência:** permita rodar `pnpm seed` múltiplas vezes sem falhar por chaves duplicadas; suporte `--reset` para limpar apenas dados de seed/teste antes de repopular.
- **Reutilização:** use os serviços/repositórios ou conexão já existentes em `apps/api`.
- **Dados 100% fictícios:** CPFs/CNPJs válidos sinteticamente, e-mails `@exemplo.test`, valores monetários inteiros/centavos (sem floats).

## 3. Perguntas ao usuário (antes de começar, se houver dúvida)
- O banco local já está rodando e com migrações aplicadas, ou o script deve assumir que o usuário sobe o Docker/Postgres antes?
- Deseja alguma senha padrão específica para os usuários de teste?

## 4. Ordem de execução

### Passo 1 — Mapeamento de schema e dependências (Subagente `research`)
- Levante a ordem exata de inserção respeitando chaves estrangeiras e constraints `NOT NULL` / `CHECK`.
- Verifique como senhas são hasheadas e como o sistema calcula/armazena valores financeiros e razão.

### Passo 2 — Estrutura do CLI (`apps/api` + `package.json` raiz)
- Crie o script de seed em `apps/api` e exponha `"seed": "pnpm --filter @pinciara/api seed"` no `package.json` raiz.
- Implemente a trava `NODE_ENV === 'production'` no início do script e o parser da flag `--reset`.

### Passo 3 — Geradores de massa de estresse (ordem por dependência)
1. **Núcleo:** usuários de teste (admin, gerente, corretor, financeiro) com permissões.
2. **Cadastros:** ~150 pessoas (proprietários, inquilinos, fiadores), ~100 imóveis/edifícios/unidades e placas.
3. **Contratos:** ~80 contratos (ativos, encerrados, em renovação) com garantias e índices.
4. **Financeiro:** 6+ meses de competências com centenas de cobranças (pagas, em aberto, vencidas), baixas, repasses, despesas e razão.
5. **Comercial e Operações:** ~200 leads no funil, interações/follow-ups, manutenções, vistorias, seguros e IPTU.
6. **Produtividade:** cartões no Kanban, eventos na Agenda e notas na árvore.

### Passo 4 — Saída clara no terminal
- Ao finalizar, imprima resumo com contagem de registros criados e credenciais (e-mail/senha) de cada perfil de teste.

## 5. Testes e Verificações obrigatórias
1. **Teste de execução:**
   - Rode `pnpm seed` e depois `pnpm seed` novamente (validar idempotência).
   - Rode `pnpm seed -- --reset` (validar limpeza + repopulação).
2. **Teste automatizado:** adicione teste unitário/integração validando a trava `NODE_ENV === 'production'` e geradores sintéticos.
3. **Checagens:**
   - `pnpm lint`
   - `pnpm typecheck`
   - `pnpm test`
4. **Verificação visual (Subagente `browser`, opcional):** abra o sistema e confirme dashboards, listagens, financeiro e kanban populados sem erros.
