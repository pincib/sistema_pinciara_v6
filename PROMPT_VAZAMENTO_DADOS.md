# Prompt: Auditoria de vazamento de dados backend → frontend

## Contexto

Plataforma Pinciara v6: monorepo pnpm. API NestJS + Kysely em `apps/api` (Postgres),
frontend Vite + React em `apps/web`, contratos Zod em `packages/shared`.
Já existem: `mascararCpfCnpj`/`sanitizarParaAuditoria` (`packages/shared/src/mascaramento.ts`),
`FiltroExcecoesGlobal` (`apps/api/src/shared-kernel/filtro-excecoes.ts`),
`seguranca-pentest.spec.ts`, Playwright (`pnpm test:e2e`). Gate geral: `pnpm qualidade`.

## Objetivo

Provar que **nenhuma resposta da API, bundle, log ou storage do navegador** expõe:
`senha_hash`, tokens/sessões, segredos/env, stack traces, SQL, colunas internas
(`deletado_em`, `criado_por`, ids de outros tenants/perfis), nem CPF/CNPJ/dados pessoais
além do que o perfil do usuário pode ver.

## Regras

- Auditar primeiro, corrigir depois. Corrigir na raiz (repository/DTO/filtro global), não rota por rota.
- Não mudar regra de negócio nem contrato que o frontend usa sem atualizar `packages/shared`.
- Nunca imprimir segredos reais no relatório: mascarar (`abc***`).
- Sem dependências novas. Commits pequenos em português: `fix(api): ...`, `test(api): ...`.

---

## Skills a usar

| Etapa         | Skill                    | Para quê                                                         |
| ------------- | ------------------------ | ---------------------------------------------------------------- |
| 1 Inventário  | `investigate-first`      | Levantar hipóteses ranqueadas por evidência antes de editar      |
| 2 Auditoria   | `api-security-review`    | OWASP API Top 10: excesso de dados (API3), BOLA, mass assignment |
| 2 Auditoria   | `security-and-hardening` | Segredos, headers, logs, LGPD                                    |
| 3 Teste ativo | `owasp-top-10-testing`   | Só se o usuário autorizar rodar Strix contra ambiente local      |
| 4 Correção    | `surgical-patch`         | Edições mínimas e localizadas                                    |
| 5 Prova       | `verify-and-stop`        | Provar critérios sem ampliar escopo                              |

---

## Etapas

### 1. Inventário (somente leitura)

1. Listar toda rota: `grep -rn "@(Get|Post|Put|Patch|Delete)" apps/api/src --include=*controller.ts`.
2. Para cada rota, anotar: o que o service retorna, se passa por DTO/schema Zod de **saída**, e o perfil exigido (`SessaoGuard`/perfis).
3. Listar colunas sensíveis em `apps/api/db/types.ts` e `apps/api/db/migrations/` (`senha_hash`, tokens, documentos, valores financeiros).
4. Procurar retorno de linha crua do banco: `select \*`, `returning \*`, `selectAll()`, `executeTakeFirst()` devolvido direto no controller, spread `...usuario`.

### 2. Auditoria estática

- **Repository/Service**: toda query exposta usa lista explícita de colunas (como `COLUNAS_PUBLICAS` em `usuarios.repository.ts`). Marcar quem não usa.
- **Controllers**: nenhuma resposta sem DTO/schema de saída. Hoje os controllers **não validam a saída** com Zod: avaliar um `.parse` (strip) nas respostas de maior risco.
- **Erros**: `FiltroExcecoesGlobal` devolve só `codigo/mensagem/correlacao`. Confirmar que `stack`/SQL/nome de tabela não vão ao cliente em nenhum caminho (inclusive erros do pg e do multer/anexos).
- **Documentos pessoais**: onde `cpf_cnpj`, telefone, e-mail saem completos, confirmar que o perfil precisa mesmo disso; senão mascarar com `mascararCpfCnpj`.
- **Exportações/busca/lixeira/auditoria**: `nucleo/exportacoes`, `nucleo/busca`, `nucleo/lixeira`, `nucleo/auditoria` devem aplicar o mesmo filtro de colunas e de perfil que as telas.
- **Logs**: `shared-kernel/logger.ts` e `registrarLog` não gravam senha, token, cookie, `Authorization`, corpo de login.
- **Headers/CORS**: `app.factory.ts` (sem `x-powered-by`, `Referrer-Policy`); checar CORS (origem fixa, sem `*` com credenciais), `Cache-Control: no-store` em rotas autenticadas, cookie `HttpOnly`/`Secure`/`SameSite`.
- **Frontend**: `grep -rnE "import\.meta\.env|VITE_|localStorage|sessionStorage|console\." apps/web/src`. Só pode haver preferências de UI (tema, último quadro); nunca token, perfil completo ou dado pessoal. Conferir também comentários e `data-*` no HTML.
- **Build**: `apps/web/dist` sem `*.map` e sem padrões `DATABASE_URL|postgres://|PRIVATE KEY|api_key|senha_hash`. Conferir `vite.config.ts` (`build.sourcemap` desligado) e `.gitignore`/`git ls-files` sem `.env`, dumps, backups (`var/`).

### 3. Teste dinâmico (API real em ambiente local de teste)

Escrever teste automatizado (Vitest em `apps/api`, no estilo de `seguranca-pentest.spec.ts`) que:

1. Sobe o app Nest, loga com cada perfil (gestor, e o de menor privilégio) e percorre **todas as rotas GET** + criar/editar das principais.
2. Varre cada JSON de resposta recursivamente e falha se achar chave ou valor casando: `senha`, `hash`, `token`, `secret`, `stack`, `sql`, `deletado_em`, regex de CPF/CNPJ sem máscara onde o perfil não deveria vê-los, e `$argon2`/`$2b$` (hash).
3. Provoca erros (id inexistente, corpo inválido, violação de unique/FK, JSON malformado) e confirma que a resposta é só `{erro:{codigo,mensagem,correlacao}}`.
4. Testa BOLA/IDOR: usuário A pede recurso de B (ou perfil sem acesso) e recebe 403/404 sem dados.
5. Testa mass assignment: enviar `senha_hash`, `perfil`, `ativo`, `deletado_em` no corpo de PATCH/POST e confirmar que são ignorados/rejeitados.

E2E (Playwright, `pnpm test:e2e`): abrir cada rota principal, capturar respostas de rede e `localStorage`/`sessionStorage`/cookies e aplicar a mesma varredura de chaves proibidas.

### 4. Correção

- Para cada achado: causa raiz → menor mudança (lista de colunas, DTO, schema de saída, máscara, filtro) → teste que falha antes e passa depois.
- Se o frontend dependia do campo removido, ajustar `packages/shared` e a tela juntos.

### 5. Prova e relatório

Rodar e anexar a saída resumida:

```
pnpm lint
pnpm typecheck
pnpm test
pnpm check:float
pnpm check:schema
pnpm test:e2e
pnpm --filter @pinciara/web build && (find apps/web/dist -name "*.map")
```
Relatório final em tabela: `rota/arquivo | dado exposto | severidade (crítica/alta/média/baixa) | correção | teste`.
Critério de aceite: zero achado crítico/alto aberto, todos os testes do item 3 verdes, `pnpm qualidade` verde.

## Fora de escopo

Pentest contra produção, trocar de autenticação, reescrever módulos, novas libs.
