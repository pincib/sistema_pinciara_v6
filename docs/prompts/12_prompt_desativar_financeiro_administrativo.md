# 12 — Prompt: desativar Financeiro e Administrativo

> Cole numa sessão do Claude Code, na raiz do repositório. Escopo: `apps/api`, `apps/web`, `packages/shared`, seeds.
> Decisão da equipe: as áreas Financeiro e Administrativo saem do produto por ora. Desligar por **flag de módulo** (reversível); código e tabelas ficam. Dados demo dessas áreas saem dos seeds/fixtures.

## Decisões fechadas

1. Desligar via `ModulosAtivosTabela` + manifestos (`ModuleManifest`), não apagando código.
2. Desligado para **todos** os perfis (gestor e comercial iguais).
3. Tabelas ficam; nenhuma migração de `DROP`. Só remover dados ilustrativos de seeds/fixtures.
4. Dashboards: remover cards e indicadores financeiros (receita, repasses, inadimplência etc.).

## Regras o tempo todo

- Português do Brasil, sem travessão longo em texto de interface.
- Reusar o mecanismo de módulos que já existe. Nada de flag nova, env nova ou abstração nova.
- Rota/API de módulo desligado responde 404 (ou o padrão já usado para módulo inativo); menu e atalhos somem.
- Jobs, avisos e integrações ligados a fin/adm não rodam com o módulo desligado.
- Mudança mínima por etapa; commit por etapa; testes verdes antes de seguir.
- Dúvida sobre o que é "administrativo": perguntar, não adivinhar.

## Skills e quando usar

| Skill | Etapa | Para quê |
|---|---|---|
| `caveman-explore` | 0 | Mapear tudo que depende de fin/adm (path:line) |
| `safe-refactor` | 2, 3 | Desligar sem quebrar chamadores |
| `ponytail-review` | 5 | Revisão do diff antes do commit final |
| `verify-and-stop` | 5 | Provar os critérios sem expandir escopo |

## Etapas

### 0. Mapa (sem editar código)

- Listar quais manifestos formam cada área. Candidatos: Financeiro = `financeiro`, `conciliacao`, `indicadores` (parte fin); Administrativo = `contratos`, `operacoes`(?). **Confirmar com o usuário** antes de seguir.
- Mapear dependentes: imports cruzados entre módulos, jobs (`apps/api/src/jobs`), avisos, lixeira, exportação, ajuda (`MANIFESTO_AJUDA`, `BLOCOS_GUIA_AJUDA`), menu e rotas do `apps/web`, cards de dashboard, seeds (`FaixaIrrfSemente`, `FAIXAS_IRRF_2024_02` e afins).
- Entrega: `docs/v6/DESATIVACAO-FIN-ADM.md` (módulo, arquivo, dependência, ação).
- Rodar `pnpm test` e `pnpm typecheck` e anotar o estado.

### 1. API: módulos desligados

- Marcar os módulos mapeados como inativos em `ModulosAtivosTabela` (migração/seed de dados, não de esquema).
- Garantir que controllers, jobs e providers desses módulos respeitam o estado inativo.
- Testes: e2e da API: rota de cada módulo desligado responde 404/inativo; job não agenda; módulos restantes intactos.

### 2. Dependências cruzadas

- Onde Cadastros, Comercial, Negócios, Produtividade chamam fin/adm (ex.: imóvel mostrando repasse, negócio gerando cobrança), cortar a chamada quando o módulo está inativo, sem quebrar o fluxo.
- Testes: os fluxos principais de Negócios e Cadastros passam com fin/adm desligados.

### 3. Web: menu, rotas, dashboards

- Menu, atalhos, busca global e ajuda escondem fin/adm a partir de módulos ativos (mesma fonte da API).
- URL direta de tela desligada cai na página padrão de "não encontrado".
- Dashboards: remover cards/indicadores financeiros; layout sem buracos.
- Testes: vitest do menu (itens fin/adm ausentes); e2e: navegar por URL direta retorna não encontrado; dashboard sem card financeiro.

### 4. Seeds e fixtures

- Remover dados ilustrativos de fin/adm dos seeds e fixtures de teste. Seeds de referência pública que não forem só demo (ex.: feriados) ficam.
- Testes: `pnpm db:seed` (ou equivalente) roda limpo do zero; nenhum teste depende do dado removido.

### 5. Fechamento

- `ponytail-review` no diff; `verify-and-stop` contra os critérios abaixo.

## Critérios de aceite

- Nenhum perfil vê ou acessa Financeiro e Administrativo (menu, URL, API, busca, ajuda).
- Cadastros, Comercial, Produtividade, Negócios, Dashboards e Administração funcionam como antes.
- Reativar = ligar o módulo em `ModulosAtivosTabela`; nenhum código apagado.
- `pnpm test`, `pnpm typecheck` e lint verdes.
