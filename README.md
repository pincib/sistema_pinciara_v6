# Plataforma Pinciara v6

ERP imobiliário para operação em desktop (pt-BR, Niterói/RJ).

## Pré-requisitos locais

- Node.js 24+
- pnpm 12+
- Docker e Docker Compose

## Como preparar o banco de desenvolvimento

1. Copie `.env.example` para `.env` (o arquivo `.env` está no `.gitignore` e nunca deve ser versionado).
2. Preencha no `.env` as variáveis locais:
   - `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB=pinciara_dev`, `DEV_PORTA_DB=5436`
   - `DATABASE_URL=postgres://<usuario>:<senha>@localhost:5436/pinciara_dev`
   - `DATABASE_URL_TEST=postgres://<usuario>:<senha>@localhost:5436/pinciara_test`
   - `DATABASE_URL_MIGRACAO=postgres://<usuario>:<senha>@localhost:5436/pinciara_dev`
   - `DEV_PORTA_API=3001` e `DEV_PORTA_WEB=5173` (opcionais; esses são os padrões)
   - `FUSO_HORARIO=America/Sao_Paulo`
   - `SESSAO_SEGREDO` e `CRON_SECRET` com valores aleatórios gerados localmente
3. Instale as dependências:

   ```bash
   pnpm install
   ```

4. Suba o PostgreSQL 16 local:

   ```bash
   docker compose up -d postgres
   ```

5. Crie o banco de testes e verifique a conexão nos dois bancos (`pinciara_dev` e `pinciara_test`):

   ```bash
   pnpm db:testar-conexao
   ```

6. Aplique as migrações no banco de desenvolvimento (`pinciara_dev`):

   ```bash
   pnpm db:migrar
   ```

7. (Opcional, para autenticar na API) Crie o primeiro usuário gestor:

   ```bash
   pnpm create-admin
   ```

## Como ligar a aplicação (prévia local)

Execute em dois terminais na raiz do repositório:

1. **Terminal 1 — API NestJS** (`http://localhost:3001`, prefixo `/api/v1`):

   ```bash
   pnpm --filter @pinciara/api exec tsx watch --env-file=../../.env src/main.ts
   ```

   > O subcomando `watch` precisa vir antes de `--env-file=../../.env`, que carrega o `.env` da raiz ao rodar dentro de `apps/api`. Para testar rapidamente no navegador ou terminal, acesse `http://localhost:3001/api/v1/health`.

2. **Terminal 2 — Frontend React + Vite** (`http://localhost:5173`, com proxy automático de `/api` para a API):

   ```bash
   pnpm --filter @pinciara/web dev
   ```

   Para rodar o build estático em modo preview (`http://localhost:4173`):

   ```bash
   pnpm --filter @pinciara/web build && pnpm --filter @pinciara/web preview
   ```

### O que já está visível no navegador agora

- `http://localhost:5173/` — página base da etapa inicial (`Tema claro` / `Tema escuro`).
- `http://localhost:5173/design` — vitrine interativa completa do Design System (`TabelaDados`, `CartaoKpi`, `SeloStatus`, `KanbanBase`, `Arvore`, `FormGrade`, `Drawer 440 px`, `ConfirmacaoDialog`, `FaixaDesligado`, os 4 `EstadoTela` e `Toast`).
- As telas operacionais dos módulos (login, shell com menus, Cadastros, Comercial, Contratos, Financeiro, Operações, Produtividade, Negócios, Dashboards e Ajuda) estão em construção na Fase 10 (`10.2` a `10.14`); todo o backend REST (`/api/v1/...`) já está ativo e funcional quando a API está ligada.

## Comandos principais

- `pnpm lint` — checa lint e formatação com Biome
- `pnpm typecheck` — valida tipos TypeScript estritos em todos os pacotes e ferramentas
- `pnpm test` — executa testes unitários e de integração
- `pnpm check:float` — garante ausência de ponto flutuante em valores e colunas monetárias
- `pnpm qualidade` — executa `lint`, `typecheck`, `test` e `check:float` em sequência
- `pnpm test:e2e` — executa os testes Playwright + acessibilidade (`@axe-core/playwright`)
- `pnpm db:migrar` — aplica as migrações pendentes no banco configurado
- `pnpm create-admin` — cria o primeiro gestor no banco
