# 13 — Prompt: visibilidade igual para gestor e comercial

> Cole numa sessão do Claude Code, na raiz do repositório. Rodar **depois** do prompt 12.
> Com Financeiro e Administrativo desligados, gestor e comercial passam a ver o mesmo: **Cadastros, Comercial, Produtividade, Negócios, Dashboards e Administração**.

## Decisões fechadas

1. Sem distinção de regras entre gestor e comercial nas áreas restantes.
2. Se fin/adm forem religados no futuro, o comercial continua sem vê-los (regra fica registrada, não implementada agora além do necessário).
3. Visibilidade pessoal/público da Agenda e Notas (prompt 10) **não muda**: é regra de dono, não de perfil.

## Regras o tempo todo

- Português do Brasil, sem travessão longo em texto de interface.
- Remover checagens de perfil nas áreas restantes, não criar camada nova de permissão.
- Validação na API continua (autenticação, dono do registro). Só cai a diferença gestor x comercial.
- Mudança mínima por etapa; commit por etapa; testes verdes antes de seguir.

## Skills e quando usar

| Skill | Etapa | Para quê |
|---|---|---|
| `caveman-explore` | 0 | Achar toda checagem de perfil (path:line) |
| `security-and-hardening` | 2 | Garantir que nada vaza além do pretendido |
| `ponytail-review` | 4 | Revisão do diff |
| `verify-and-stop` | 4 | Provar os critérios |

## Etapas

### 0. Mapa (sem editar código)

- Listar toda checagem de perfil (gestor/comercial): guards, voters (`AnexosVoterService` e afins), decorators, `AtorComercial`, menu do web, condicionais de tela.
- Classificar: (a) área restante, remover; (b) fin/adm, manter (comercial nunca vê); (c) regra de dono, manter.
- Entrega: `docs/v6/VISIBILIDADE-PERFIS.md`. Confirmar com o usuário os casos duvidosos.

### 1. API

- Remover a diferença gestor x comercial nas rotas de Cadastros, Comercial, Produtividade, Negócios, Dashboards e Administração.
- Testes: e2e com usuário comercial acessa as 6 áreas com o mesmo resultado do gestor; rotas fin/adm seguem negadas ao comercial.

### 2. Web

- Menu e telas iguais para os dois perfis nas 6 áreas; remover botões/abas condicionais a perfil.
- Testes: vitest do menu por perfil (lista idêntica); e2e logado como comercial navega pelas 6 áreas.

### 3. Segurança

- `security-and-hardening`: conferir que regra de dono (agenda/notas pessoais, anexos) não foi removida junto.
- Teste: comercial não lê nota pessoal de outro usuário.

### 4. Fechamento

- `ponytail-review`; `verify-and-stop`.

## Critérios de aceite

- Comercial e gestor veem e fazem o mesmo em Cadastros, Comercial, Produtividade, Negócios, Dashboards e Administração.
- Comercial nunca vê Financeiro/Administrativo, mesmo se religados.
- Regra de dono intacta.
- `pnpm test`, `pnpm typecheck` e lint verdes.
