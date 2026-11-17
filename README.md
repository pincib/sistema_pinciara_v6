# Plataforma Pinciara v6

ERP imobiliário para operação em desktop (pt-BR, Niterói/RJ).

## Pré-requisitos locais

- Node.js 24+
- pnpm 12+
- Docker e Docker Compose

## Como subir o banco de desenvolvimento

1. Copie `.env.example` para `.env` (o arquivo `.env` está no `.gitignore` e nunca deve ser versionado).
2. Preencha no `.env` as variáveis locais:
   - `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB=pinciara_dev`, `DEV_PORTA_DB=5436`
   - `DATABASE_URL=postgres://<usuario>:<senha>@localhost:5436/pinciara_dev`
   - `DATABASE_URL_TEST=postgres://<usuario>:<senha>@localhost:5436/pinciara_test`
   - `DATABASE_URL_MIGRACAO=postgres://<usuario>:<senha>@localhost:5436/pinciara_dev`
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

## Comandos principais

- `pnpm lint` — checa lint e formatação com Biome
- `pnpm typecheck` — valida tipos TypeScript estritos em todos os pacotes e ferramentas
- `pnpm test` — executa testes unitários
- `pnpm check:float` — garante ausência de ponto flutuante em valores e colunas monetárias
