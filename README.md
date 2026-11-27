# Plataforma Pinciara v6

ERP imobiliário para uma imobiliária de Niterói/RJ (uma empresa só, de 5 a 20 usuários, somente desktop, pt-BR). Substitui o conjunto de sistemas separados que a equipe usava (CRM, financeiro de locação, Notion, Trello, agenda e planilhas) por **um único sistema em que o imóvel é o centro**: proprietários, inquilinos, leads, placas, contratos, cobranças, repasses e tarefas giram em torno dele.

## O que o sistema faz

| Módulo            | Para que serve                                                                                                                                                                                     |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cadastros**     | Imóveis, pessoas (com vários papéis, como proprietário e inquilino), edifícios, importação por CSV e fila de pendências.                                                                           |
| **Comercial**     | Funil de leads (kanban), rodízio entre corretores, SLA de primeiro contato de 1 hora, follow-ups, imóveis semelhantes sugeridos por IA, modelos de mensagem e link `wa.me` (sem envio automático). |
| **Contratos**     | Contratos de locação com PDF gerado a partir de modelo editável, garantias, eventos e reajustes.                                                                                                   |
| **Financeiro**    | Grade mensal de cobranças, baixas, multa de 2% e juros de 1% ao mês, repasse ao proprietário, despesas, IRRF, régua de cobrança, fechamento de mês e razão auditável.                              |
| **Conciliação**   | Conferência dos lançamentos com o extrato bancário.                                                                                                                                                |
| **Operações**     | Vistorias, manutenções, seguros, tributos e trocas.                                                                                                                                                |
| **Placas**        | Controle das placas de imóveis.                                                                                                                                                                    |
| **Negócios**      | Acompanhamento de negócios e atualização bimestral.                                                                                                                                                |
| **Produtividade** | Kanban de tarefas, agenda, notas em blocos e tabelas livres.                                                                                                                                       |
| **Dashboards**    | Indicadores administrativos, comerciais e financeiros.                                                                                                                                             |
| **Integrações**   | Status dos adapters (boleto, Pix, NFS-e, assinatura, portais). Sem credencial, respondem `Desligado`, e nenhuma tela afirma envio ou emissão.                                                      |
| **Núcleo**        | Login com sessão, perfis e permissões, auditoria, busca global (`Ctrl+K`), lixeira, exportações, anexos (Google Drive), avisos e ajuda.                                                            |

### Princípios que não se quebram

- **Dinheiro em centavos inteiros** (`bigint`) e percentuais em pontos-base. Nunca ponto flutuante.
- **Mês fechado é imutável**, garantido por trigger no banco e pelo serviço.
- **Razão financeiro append-only**, com hash encadeado (SHA-256).
- **Negar por padrão**: toda rota declara uma permissão `módulo.ação`; sem declaração, a rota não sobe.
- Relações obrigatórias garantidas pelo banco; migrações publicadas nunca são editadas.
- Só dados fictícios no repositório.

### Arquitetura e stack

Monorepo pnpm: `apps/web` (React + Vite), `apps/api` (NestJS + Kysely sobre PostgreSQL 16) e `packages/shared` (tipos e regras compartilhadas). Em produção, front e API ficam no mesmo domínio na Vercel e o banco no Supabase. Testes com Vitest e Playwright + axe (acessibilidade).

### Documentação

- [`docs/v6/03_context.md`](docs/v6/03_context.md): negócio, regras e decisões.
- [`docs/v6/01_brain_system.md`](docs/v6/01_brain_system.md): arquitetura, banco, permissões e rotas.
- [`docs/v6/02_roadmap.md`](docs/v6/02_roadmap.md): ordem de construção.

## Como rodar

### Pré-requisitos locais

- Node.js 24+
- pnpm 12+
- Docker e Docker Compose

### Como preparar o banco de desenvolvimento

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

### Como ligar a aplicação (prévia local)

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

#### O que está disponível no navegador

- `/login` e `/`: autenticação com sessão `httpOnly` + CSRF, navegação desktop (≥ 1280 px) filtrada por perfil e módulo, busca global (`Ctrl+K`), avisos e painel inicial.
- `/design` e `/design/shell`: vitrine dos componentes do sistema nos temas claro e escuro.
- Telas dos módulos: Administração, Cadastros (Imóveis, Pessoas, Edifícios, Importação CSV, Pendentes), Placas, Contratos, Financeiro, Conciliação, Integrações, Comercial, Operações, Produtividade (Kanban, Agenda, Notas e Tabelas livres), Negócios, Dashboards, Ajuda e Avisos.

### Comandos principais

- `pnpm lint` — checa lint e formatação com Biome
- `pnpm typecheck` — valida tipos TypeScript estritos em todos os pacotes e ferramentas
- `pnpm test` — executa testes unitários e de integração
- `pnpm check:float` — garante ausência de ponto flutuante em valores e colunas monetárias
- `pnpm qualidade` — executa `lint`, `typecheck`, `test` e `check:float` em sequência
- `pnpm test:e2e` — executa os testes Playwright + acessibilidade (`@axe-core/playwright`)
- `pnpm db:migrar` — aplica as migrações pendentes no banco configurado
- `pnpm create-admin` — cria o primeiro gestor no banco
