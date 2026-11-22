# 05 — Prompt de code review e code audit — Plataforma Pinciara v6

> Cole este arquivo inteiro numa sessão do Claude Code.
> É uma auditoria **somente leitura**: o agente lê, mede, roda os testes e escreve relatório. Não corrige nada.
> Referências: `docs/v6/01_brain_system.md`, `02_roadmap.md`, `03_context.md`, `04_prompt_orquestrador.md`, `docs/pendencias.md`, `docs/progresso/`.
> A correção dos achados fica para um prompt separado, depois que você ler o relatório.

---

## Objetivo

Fazer o **code review** e o **code audit** completos da Plataforma Pinciara v6 e entregar tudo em `docs/revisao/`, terminando em `docs/revisao/RELATORIO-AUDITORIA.md`.

Duas lentes, que as etapas abaixo etiquetam:

- **[Review]** olha o código existente arquivo a arquivo: corretude local, qualidade, tamanho, duplicação, testes. Etapas 5, 6, 7 e 9.
- **[Audit]** olha o sistema inteiro: aderência à spec, segurança, dinheiro, banco, produção. Etapas 0, 1, 2, 3, 4, 8 e 10.

**Escopo:** `apps/api` (src, db/migrations, db/seeds, test), `apps/web/src`, `packages/shared`, `tools`, `e2e`, e as configurações (`package.json`, `tsconfig*`, `biome.json`, `vercel.json`, `docker-compose.yml`, `.github`, `.env.example`).

**Critério de conclusão:** as etapas 0 a 10 têm arquivo em `docs/revisao/`; o relatório final existe; todo achado traz evidência (`arquivo:linha` ou saída de comando); o relatório diz com honestidade o que foi lido por inteiro, o que foi amostrado e o que não foi lido.

---

## 1. Leitura obrigatória antes de qualquer etapa

Leia na íntegra, nesta ordem:

1. `docs/v6/01_brain_system.md`
2. `docs/v6/03_context.md`
3. `docs/v6/02_roadmap.md`
4. `docs/v6/04_prompt_orquestrador.md`
5. `docs/pendencias.md`
6. Os documentos de `docs/progresso/` (o que cada etapa diz que entregou).

Regra de prevalência quando os documentos divergem: `03` §1.3 vale mais que `03` §12, que vale mais que `01`, que vale mais que `02`.

Divergência entre código e spec **não é automaticamente erro do código**. A spec pode estar desatualizada. Em cada caso, registre qual dos dois lados parece o correto e por quê.

---

## 2. Regras (somente leitura)

1. Não edite, crie nem apague nada fora de `docs/revisao/`. Isso vale para código, testes, migrações, `docs/v6/`, `docs/pendencias.md` e `docs/progresso/`.
2. Git só de leitura: `status`, `log`, `diff`, `show`, `blame`, `ls-files`, `grep`. Nada de commit, branch, stash, reset, checkout ou push.
3. Comandos permitidos: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm check:float`, `pnpm test:e2e`, `pnpm audit`, `pnpm --filter @pinciara/web build`.
4. Banco: só o banco local de teste (`pinciara_test`), pelos comandos do projeto. Nunca rode `db:desfazer-ultima`, `restaurar`, `backup`, `create-admin`, nem aponte para uma `DATABASE_URL` de produção.
5. **Nunca abra `.env`.** Se encontrar segredo em arquivo versionado ou no histórico do Git, registre só o arquivo, o commit e o tipo de segredo. Nunca o valor.
6. Scripts descartáveis (por exemplo, recalcular centavos à mão) ficam no diretório temporário da sessão, fora do repositório.
7. Nenhum achado sem evidência. Sem evidência, ele vira "Hipótese" e fica numa seção própria.
8. Severidade honesta. "Nada encontrado nesta área" é um resultado válido e deve aparecer com o que foi checado. Registre também o que está bom, com evidência.
9. Não conserte "só um detalhe". Registre.
10. Se o contexto apertar, grave o que já tem em `docs/revisao/` e continue por módulo. Não confie na memória: reabra o arquivo antes de citar linha.

---

## 3. Formato de cada achado

```markdown
### A-<etapa>.<n> — <título curto>
- **Severidade:** Crítico | Alto | Médio | Baixo | Informativo
- **Confiança:** Confirmado | Provável | Hipótese
- **Lente:** Review | Audit
- **Onde:** caminho/arquivo.ts:linha (mais de um, se for o caso)
- **O que está errado:** uma ou duas frases
- **Cenário de falha:** entrada ou situação concreta → resultado errado
- **Evidência:** trecho curto ou saída do comando
- **Spec:** seção de 01/02/03 que se aplica, ou "sem regra escrita"
- **Como corrigir (não aplicar):** direção da correção
- **Esforço:** P (até 1 h) | M (até 1 dia) | G (mais de 1 dia)
```

Severidade:

- **Crítico:** perde ou vaza dinheiro ou dado pessoal; burla autenticação ou permissão; impede o deploy.
- **Alto:** viola regra de negócio ou invariante da spec com efeito em uso real; falha provável em produção.
- **Médio:** defeito que aparece em casos específicos ou degrada com volume.
- **Baixo:** manutenção, clareza, duplicação.
- **Informativo:** observação sem ação obrigatória.

---

## 4. Hipóteses já levantadas

Uma leitura anterior encontrou os pontos abaixo. **Não os aceite.** Para cada um: confirme, refute ou refine, com evidência, na etapa indicada.

| Id | Hipótese | Onde olhar | Etapa |
|---|---|---|---|
| H1 | O cron do `vercel.json` aponta para `/api/v1/jobs/executar-diario`, que não existe. O `JobsController` só tem `ciclo-bimestral` e `alertas-vencimento`, ambos `POST`, e a spec (`01` §11.16) lista 7 jobs. O Vercel Cron chama por `GET`: confirme na documentação oficial se tiver acesso, senão marque "Provável". | `vercel.json`, `apps/api/src/jobs/jobs.controller.ts` | 1, 8 |
| H2 | Anexos: sem `ANEXOS_DRIVER=drive`, o padrão é `MemoriaArmazenamento`, que devolve `uploadUrl` do tipo `memory://` em vez de responder "Desligado". Não existe implementação real do Drive. | `anexos/anexos.module.ts`, `anexos/armazenamento.port.ts` | 8 |
| H3 | Fechamento do mês: a simulação bloqueia 3 casos e a spec pede 5. O aviso de cobranças em aberto não exige justificativa (`03` §5.9). A verificação do razão carrega a tabela toda em memória e roda a cada simulação. | `financeiro/fechamentos/fechamentos.service.ts`, `financeiro/razao/razao.hash.ts` | 3 |
| H4 | `kanban_cards` não tem `contrato_id`. A decisão C1 do `pendencias.md` e `03` §1.3 e §4.7 falam em vínculo opcional a lead ou contrato. | migração `0042_kanban.ts` | 1, 4 |
| H5 | Não há `trust proxy`. Na Vercel, `req.ip` seria o do proxy e o IP da auditoria perde o sentido. | `apps/api/src/app.factory.ts` | 8 |
| H6 | O CSP é `style-src 'self'`. O Tiptap/ProseMirror pode injetar uma tag `<style>`. Os testes E2E não cobrem isso porque o Vite preview não aplica os headers do `vercel.json`. | `vercel.json`, `apps/web` (Tiptap) | 7, 8 |
| H7 | `LeadPolicy` liga usuário a corretor também pelo e-mail da pessoa. `podeEscreverNoLead` libera quando o lead não tem corretor, e `exigirPermissaoEscritaLead` sai cedo sem usuário e sem perfil. | `comercial/lead.policy.ts` | 2 |
| H8 | Ativar e desativar módulo não gera auditoria. | `nucleo/modulos.registry.ts`, `nucleo/modulos.controller.ts` | 5 |
| H9 | Não há retentativa em erro `40001` e `40P01`, que `01` §4.3 pede no financeiro. | busca por `40001` | 3 |
| H10 | O pool do `pg` não define `max` nem `ssl`. Verifique a compatibilidade com o pooler de transação do Supabase e com serverless. | `shared-kernel/banco.ts` | 8 |
| H11 | Recorrência mensal da agenda calcula em UTC (`getUTC*`). Eventos depois das 21h em Brasília podem cair no dia errado. | `produtividade/agenda/agenda.service.ts` | 3, 5 |
| H12 | `estornarBaixa` ainda checa `to_regclass('public.repasses')` (resíduo da época em que a tabela não existia). O repasse usa o status `cancelado`, e `01` §7.1 fala em `estornado`. | `financeiro/baixas/baixas.service.ts`, migração `0025` | 5, 9 |
| H13 | `removerQuadro` apaga de verdade, sem lixeira e sem `antes` na auditoria (`03` §5.16). | `produtividade/kanban/kanban.service.ts` | 5 |
| H14 | Cada requisição faz 3 consultas de guard (sessão, módulo, permissão), sem cache. | `sessao.guard.ts`, `modulos.registry.ts`, `permissoes.service.ts` | 5 |
| H15 | Cada `falha_login` grava na cadeia de auditoria sob lock advisory global. Sem limite de tentativas (P9, risco aceito), isso permite inchar a tabela e causar contenção de escrita. | `nucleo/auth/auth.service.ts`, `nucleo/auditoria/auditoria.hash.ts` | 2 |
| H16 | A etapa 10.11 está no disco sem commit e sem checkbox no roadmap. O Kanban de tarefas só tem `<select>` (sem dnd-kit). O cliente de Notas não restaura da lixeira nem arquiva. A Agenda só lista, cria e remove. | `apps/web/src/produtividade/`, `e2e/produtividade.spec.ts` | 1, 7 |
| H17 | Documentação defasada: o README diz que as telas 10.2 a 10.10 estão "em construção"; a numeração das migrações no roadmap não bate com a real (por exemplo `0019`). | `README.md`, `02_roadmap.md` | 1, 9 |
| H18 | A cobertura do `check-no-float` no `apps/web` pode ser parcial. | `tools/check-no-float.ts` | 3 |

---

## 5. Skills

Use a skill pelo **nome exato** quando o ambiente a tiver. Se não tiver, siga a lista "Verificar" da etapa: ela é o procedimento oficial. A falta de uma skill nunca é motivo para parar.

| Skill | Para quê | Etapas |
|---|---|---|
| `verify-and-stop` | conferir o aceite item por item e parar, sem ampliar escopo | 0, 6, 8, 10 |
| `investigate-first` | hipóteses ordenadas antes de concluir causa; falha sem causa clara; divergência de centavo | 0, 1, 2, 3, 5, 8 |
| `ponytail-review` | a lógica está certa, está testada, cada linha é necessária | 1, 3, 5, 6, 7, 10 |
| `ponytail-audit` | auditoria ampla: bugs, segurança, carga, o que deletar | 5, 9 |
| `ponytail-debt` | lista dos atalhos marcados com `shortcut:` como dívida técnica | 9 |
| `ponytail-gain` | (opcional) medir quanto código enxuto poupa | 9 |
| `lean-build` | detectar superengenharia: abstração, opção ou dependência que ninguém pediu | 5, 9 |
| `security-review` | autenticação, permissões, IDOR, injeção, CSRF, anexos, financeiro | 2, 3, 4, 7, 8 |
| `migration` | migrações reversíveis, seguras, nunca editadas depois de publicadas | 4 |
| `code-review` | revisão de correção com alvo por caminho, por exemplo `/code-review medium apps/api/src/financeiro` | 5, 7 |
| `web-perf` | desempenho e bundle do front | 7 |
| `impeccable` | auditoria de UI e acessibilidade, só em modo de análise (sem editar) | 7 |

Não use as skills da lista de exclusão do `02` §12.2 (Firebase, Base44, Railway, Prisma, Google Maps, SEO, `caveman-*`, `cavecrew`, `ponytail` e `ponytail-help` de estilo). `safe-refactor` e `surgical-patch` não entram aqui: elas alteram código.

Neste ambiente não há skill de Supabase, Playwright nem de acessibilidade: nessas áreas siga a lista "Verificar" da etapa.

**Subagentes.** Nas etapas 5, 6 e 7 use subagentes de leitura (`Explore` ou `general-purpose`), um por módulo ou pasta, em paralelo. Cada um devolve achados no formato da seção 3 com `arquivo:linha`. Só você escreve em `docs/revisao/` e só você confere a evidência antes de aceitar um achado.

---

## 6. Etapas

Faça na ordem. Ao fim de cada etapa grave `docs/revisao/etapa-<n>-<slug>.md` com os achados, a lista dos arquivos efetivamente abertos e o que ficou sem ler. Não pare entre etapas para pedir confirmação.

### Etapa 0 — Linha de base [Audit]
**Skills:** `verify-and-stop`, `investigate-first`.

**Verificar**
- `git status`, `git branch`, `git log -20`. Anote se a árvore está suja e por quê.
- Linhas por pasta de `apps/api/src`, `apps/web/src`, `packages/shared/src`. Liste arquivos com mais de 500 linhas.
- Rode `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm check:float` e `pnpm test:e2e`. Registre resultado, número de testes e tempo.
- `pnpm audit --prod` (se não houver rede, registre).
- `pnpm --filter @pinciara/web build` e o tamanho de cada chunk.
- Se algo falhar, **não conserte**. Use `investigate-first`: liste hipóteses, ordene por probabilidade, diga qual leitura ou comando decidiria entre elas.

**Entregável:** `etapa-0-linha-de-base.md` com a tabela comando × resultado × tempo.
**Aceite:** todos os comandos foram rodados e têm resultado registrado, verde ou vermelho.

### Etapa 1 — Aderência à spec [Audit]
**Skills:** `ponytail-review`, `investigate-first`.

**Verificar**
- Para cada etapa marcada `[x]` no `02_roadmap.md`: a entrega existe? O teste de aceite existe e assere o que o aceite descreve? Tabela: etapa × entrega × teste × veredito (ok, parcial, ausente, divergente).
- **Rotas:** extraia todas as rotas dos controllers e dos manifestos e compare com `01` §11. Aponte rota faltando, rota extra, permissão diferente da tabela e manifesto que não bate com os decorators.
- **Banco:** tabelas, colunas e constraints de `01` §8 contra as migrações. Enums de `01` §7.1 contra os `CHECK`.
- **Jobs:** `01` §11.16 contra o `JobsController` e o `vercel.json`.
- **Ambiente:** `01` §14 contra `process.env.*` no código e contra o `.env.example` (sem abrir `.env`).
- **Decisões:** cada linha da tabela `03` §1.3 contra o código (multa 2%, juros 1% pro rata, baixa parcial recusada, destino da multa, crédito do excedente, SLA 1 h, login sem limite, corretor vê todos os leads, etc.).
- **Regras:** `03` §5, uma a uma, contra o código.
- **Pendências:** estado real de P1 a P20 e de C1 a C9. Alguma "Resolvida" no papel ainda está aberta no código?

**Entregável:** `etapa-1-aderencia-spec.md`.
**Aceite:** toda linha das tabelas de rotas de `01` §11 tem veredito.

### Etapa 2 — Segurança [Audit]
**Skills:** `security-review`, `investigate-first`.

**Verificar**
- **Sessão e senha:** token guardado como hash, flags do cookie, expiração, revogação no logout, na troca de senha e ao desativar o usuário, mensagem e tempo de resposta do login, `trocar_senha` imposto em todas as rotas, origem do IP.
- **CSRF:** toda mutação exige o header. Liste as rotas isentas (login, cron, feed ICS) e confira cada uma. Procure `GET` com efeito colateral.
- **Autorização:** para cada controller, a permissão declarada combina com a sensibilidade da rota? Rotas `somenteSessao` (lixeira, busca, exportações, avisos, ajuda) filtram por permissão do módulo dentro do serviço?
- **IDOR:** leads (corretor × lead alheio), anexos (voter da entidade dona), agenda (visibilidade na consulta e no feed por token), notas, tabelas livres, kanban, lixeira (restaurar entidade de outro módulo), exportações.
- **Entrada:** toda rota valida body, query e params com Zod? Limites de tamanho (CSV, JSON), paginação com teto, regex com risco de ReDoS, `LIKE` sem escape.
- **Injeção:** todo uso de `sql` com interpolação ou `sql.raw`, nomes de tabela e `ORDER BY` dinâmicos (por exemplo `referenciaTabelaSegura`).
- **Dados pessoais:** CPF e CNPJ completos em resposta, log, auditoria, busca e **exportações** (xlsx, pdf, csv).
- **Erros e logs:** nenhuma resposta vaza stack, SQL ou nome de tabela; `detalhes` do `DominioErro` não expõe interno; o logger não grava PII.
- **Segredos:** `git ls-files` por `.env*`; histórico (`git log --all --stat -- .env*`); padrões de chave no código; comportamento com `CRON_SECRET` vazio.
- **Dependências:** `pnpm audit`; confira no lockfile que os nomes dos pacotes são os oficiais (typosquatting).
- **Honestidade das integrações:** nenhuma resposta ou tela diz "enviado", "emitido" ou "transmitido" com integração desligada; WhatsApp é só link `wa.me`.
- **Risco aceito P9** (sem limite de tentativas): registre como risco aceito e avalie o efeito combinado com H15.

**Entregável:** `etapa-2-seguranca.md`, com uma tabela rota × permissão × dono × veredito.
**Aceite:** todas as rotas `somenteSessao` e todas as rotas que recebem id de outra entidade foram analisadas.

### Etapa 3 — Dinheiro e financeiro [Audit]
**Skills:** `security-review`, `investigate-first`, `ponytail-review`.

**Verificar**
- **Float:** `number`, `Number(`, `parseFloat`, `toFixed`, `Math.round` sobre valor monetário em `apps/api`, `packages/shared` e `apps/web`. O que o `check-no-float` varre e o que deixa de fora (H18).
- **Recalcule à mão** (script no diretório temporário) e compare com o código e com os testes:
  - encargos de R$ 1.000,00 pagos 10 dias depois do vencimento: multa 20,00, juros 3,33, total 1.023,33;
  - pro rata de contrato que começa no dia 16, com início e fim inclusivos;
  - `dividirPorCotas(1000, [3333, 3333, 3334])` soma exatamente 1000;
  - `parcelar` do IPTU (100 em 3 cotas = 34, 33, 33);
  - reajuste de 10% sobre R$ 1.000,00, incluindo data-base 29/02 e variação negativa;
  - rescisão no dia 1 e no último dia do contrato;
  - repasse com a regra P1 (base com multa e juros, taxa só sobre o aluguel, IRRF pela vigência da data do pagamento), soma exata ao centavo;
  - excedente de baixa virando crédito e fora do repasse.
- **Concorrência:** baixa, estorno, repasse, fechamento e geração mensal. `FOR UPDATE`, ordem dos locks (cobrança, depois razão), chance de deadlock, idempotência (`UNIQUE` + `ON CONFLICT`), retentativa (H9).
- **Razão:** hash, saldo, imutabilidade; todo insert em `razao` passa pelo `RazaoService`? Verificação em memória (H3).
- **Fechamento:** os 5 bloqueios e o aviso com justificativa de `01` §8.6.1 e `03` §5.9; reabertura (só gestor, motivo com 5 ou mais caracteres, linha `ajuste`).
- **Datas:** fuso `America/Sao_Paulo` contra UTC em vencimento, pro rata, aging, régua, agenda (H11); feriados.
- **Transições de status:** cobrança, baixa e repasse. Estorno de cobrança atrasada, crédito já utilizado.
- **Mês fechado:** a trava por tabela existe nas migrações? Se rodar SQL de teste, só em `pinciara_test`, dentro de `BEGIN ... ROLLBACK`.

**Entregável:** `etapa-3-dinheiro-financeiro.md`, com a tabela de recálculos (esperado × obtido).
**Aceite:** todo recálculo listado tem resultado esperado, resultado do código e veredito.

### Etapa 4 — Banco e migrações [Audit]
**Skills:** `migration`, `security-review`.

**Verificar**
- Leia as 48 migrações, em ordem.
- **Imutabilidade:** para cada arquivo, `git log --oneline -- <arquivo>`. Mais de um commit: foi editada depois de publicada?
- Reversibilidade (`down`), idempotência, ordem das dependências.
- **Invariantes exigidas por `01`:** tabelas append-only (auditoria, razão, movimentos de placa, eventos de contrato, histórico de etapas); mês fechado; cotas `DEFERRABLE`; partes do contrato; `CHECK` da placa utilizada; lead com imóvel; repasse só com cobrança paga; `enviado_realmente = false`; regex de competência; enums por `CHECK`; valores não negativos.
- Índices em toda FK; índices de busca (`pg_trgm`); consultas dos repositórios que ficariam sem índice.
- **Privilégios:** `anon` e `authenticated` sem acesso ao schema `public`; usuário da aplicação sem superusuário; `search_path`; funções `SECURITY DEFINER`.
- **`db/types.ts` contra o schema real:** migre `pinciara_test` do zero, extraia o schema (em arquivo temporário) e compare tabelas e colunas com os tipos.
- Existe teste que migra do zero e compara o schema (`01` §12)?
- **Seeds:** dados sintéticos; CPF de exemplo; feriados com fonte; IRRF marcado "a validar".
- **Supabase:** pooler de transação contra o uso de `pg` e de `pg_advisory_xact_lock` (ok dentro de transação; lock de sessão não); `SET` fora de transação.

**Entregável:** `etapa-4-banco-migracoes.md`, com a tabela invariante × onde é garantida × testada?
**Aceite:** todas as 48 migrações têm situação registrada.

### Etapa 5 — Backend: arquitetura e qualidade [Review]
**Skills:** `code-review`, `ponytail-review`, `ponytail-audit`, `lean-build`, `investigate-first`.

Percorra cada módulo de `apps/api/src`, do maior para o menor: `cadastros`, `financeiro`, `nucleo`, `produtividade`, `operacoes`, `comercial`, `contratos`, `placas`, `negocios`, `anexos`, `indicadores`, `conciliacao`, `avisos`, `shared-kernel`, `ajuda`, `integracoes`, `jobs`.

**Verificar em cada um**
- **Camadas** (`01` §3.1 e §4.1): controller fino, regra no serviço, SQL no repositório. Algum módulo importa o repositório de outro? Dependência circular?
- **Escritas:** monte a matriz escrita × transação × auditoria na mesma transação × permissão × versão otimista. Aponte as lacunas (H8, H13).
- **Lixeira:** apagar vai para a lixeira, não apaga de verdade (`03` §5.16).
- **Erros:** `DominioErro` com código; nenhum `throw new Error` de regra de negócio; triggers traduzidos.
- **Tamanho e complexidade:** arquivos com mais de 500 linhas, funções com mais de 60, duplicação, abstração sem uso, código morto (H12), `any`, casts, `TODO`.
- **Desempenho:** N+1, consulta dentro de loop, listagem sem limite, `selectAll` em tabela grande, trabalho em memória que deveria ser SQL, guards (H14), partida a frio do Nest na Vercel.
- **Jobs:** idempotência e registro em `jobs_execucoes`.
- **Nomes:** português, consistentes com o glossário de `03` §11.

**Entregável:** `etapa-5-backend.md`, uma seção por módulo, cada uma com "arquivos abertos" e "arquivos não abertos".
**Aceite:** nenhum módulo sem seção; a cobertura de leitura é honesta.

### Etapa 6 — Testes [Review]
**Skills:** `ponytail-review`, `verify-and-stop`.

**Verificar**
- Mapa aceite do `02` → teste: ok, fraco ou ausente.
- **Qualidade:** asserção real ou só "não lançou erro"? Mock no lugar de banco real? Testes de trigger via SQL direto? Testes de segurança exigidos em `01` §12 (IDOR de lead, anexo sem dono, busca sem CPF completo, CSRF, sessão expirada)? Teste de migração? Propriedades de cotas e rateio?
- **Histórico:** `git log -p -- '**/*.test.*' 'e2e/**'` procurando asserção removida ou enfraquecida, `.skip`, `.only`, timeout aumentado, retentativa adicionada. A regra 13 do `04` ("não altere testes para passar") foi respeitada?
- **Flaky:** rode `pnpm test` e `pnpm test:e2e` duas vezes e compare.
- **Dados:** CPF, e-mail ou endereço que pareçam reais nos testes e fixtures.
- **E2E:** os fluxos críticos de 11.1 existem? Há axe em todas as telas, nos dois temas?
- **Isolamento:** banco compartilhado entre suítes; ordem de execução.

**Entregável:** `etapa-6-testes.md`.
**Aceite:** toda etapa `[x]` do roadmap tem linha no mapa aceite → teste.

### Etapa 7 — Frontend: revisão técnica [Review]
**Skills:** `code-review`, `web-perf`, `impeccable` (só análise), `security-review`, `ponytail-review`.

Esta etapa avalia o código, não a estética. O refino visual e de textos tem prompt próprio.

**Verificar**
- **Arquitetura:** `app/`, `shell/`, `design/`, módulos; rotas lazy; guarda de rota (o front esconde, o back decide).
- **Cliente HTTP:** header de CSRF, tratamento de 401 e 403, erro por `codigo`. Há `fetch` direto que escapa do cliente (por exemplo a exportação de CSV de tabelas livres)?
- **Estados:** tabela tela × (vazio, carregando, erro, sem permissão, conteúdo).
- **Dinheiro e datas:** formatar e converter com `packages/shared`; nenhum `Number` sobre centavos; fuso.
- **React:** race condition em `useEffect` com fetch, cancelamento, estado velho depois de mutação, tratamento do 409 por versão, listas grandes sem paginação.
- **Acessibilidade:** teclado, foco em drawer e diálogo, rótulos, `aria-live` nos avisos, alternativa em `<select>` ao arrastar.
- **Segurança:** `dangerouslySetInnerHTML`, `target="_blank"` sem `rel`, uso de `localStorage`, source maps em produção, CSP contra bibliotecas (H6).
- **Bundle:** o que carrega na rota inicial; chunks.
- **Duplicação** entre telas e arquivos com mais de 300 linhas.
- **Consistência com `03` §3:** liste os desvios. Quem corrige é o prompt de refino.

**Entregável:** `etapa-7-frontend.md`.
**Aceite:** todas as pastas de `apps/web/src` têm seção.

### Etapa 8 — Prontidão para produção [Audit]
**Skills:** `security-review`, `verify-and-stop`, `investigate-first`.

**Verificar**
- `vercel.json`: rewrites, crons, headers, CSP. O handler da Vercel (`api/index.ts` na raiz e `apps/api/api/index.ts`). Versão do Node, build, instalação.
- **Cron:** rotas, método HTTP, autenticação, `CRON_SECRET`, frequência (P5), registro em `jobs_execucoes` (H1).
- **Anexos e Drive** (P3 e P4): comportamento padrão silencioso (H2).
- **Variáveis de ambiente:** todas as lidas no código estão documentadas? (H10, H5).
- **Supabase:** pooler (6543) para a aplicação, conexão direta (5432) para migrações, SSL, `max` do pool em serverless, timeouts.
- **Cookies e proxy:** `Secure`, `SameSite`, mesmo domínio, `trust proxy`.
- **CI** (`.github/workflows`): roda `qualidade`? Sobe Postgres? Roda E2E?
- **Backup e restauração** (`tools/backup.ts`, `tools/restaurar.ts`): senha no argv ou em variável, recusa banco não vazio sem `--forcar`.
- **Observabilidade:** log JSON, correlação, `/health`; as métricas simples de `01` §13 existem?
- **Checklist de go-live** de `02` 12.4 contra o estado real. Lembrete do plano pago antes de uso comercial (P6).

**Entregável:** `etapa-8-producao.md`, com veredito "pronto" ou "não pronto" e a lista de bloqueadores.
**Aceite:** o veredito cita cada bloqueador com `arquivo:linha`.

### Etapa 9 — Dívida técnica, excesso e código morto [Review]
**Skills:** `ponytail-debt`, `ponytail-audit`, `ponytail-gain` (opcional), `lean-build`.

**Verificar**
- Lista de `shortcut:`, `TODO`, `FIXME`, `@ts-ignore`, `biome-ignore`, `any`, `as unknown as`.
- Exports sem uso, arquivos órfãos, dependências do `package.json` que ninguém importa, dependências duplicadas ou pesadas sem necessidade, `tools/` e `packages/shared` realmente usados.
- Camadas e interfaces com uma implementação só (uma porta como `ArmazenamentoAnexos` se justifica; as demais, provavelmente não).
- Documentação defasada (H17).
- Estimativa do que dá para deletar (linhas e arquivos) e o risco de deletar.

**Entregável:** `etapa-9-divida-excesso.md`.
**Aceite:** a lista de dívida tem local e custo estimado para cada item.

### Etapa 10 — Consolidação e relatório final [Audit]
**Skills:** `verify-and-stop`, `ponytail-review`.

**Fazer**
- Deduplique, reclassifique severidade e mova para "Hipóteses abertas" o que ficou sem evidência.
- Resolva cada hipótese H1 a H18: confirmada, refutada ou refinada, com a referência do achado.
- Tabela de cobertura: pasta × lida por inteiro / amostrada / não lida.

**Estrutura de `docs/revisao/RELATORIO-AUDITORIA.md`**
1. Veredito em até 5 linhas: pode ir para produção? O que bloqueia?
2. Os 10 achados mais graves.
3. Tabela completa de achados.
4. O que está bom, com evidência.
5. Spec × código: divergências e qual lado corrigir.
6. Riscos aceitos (P9 e os demais).
7. Plano de correção em ondas, com esforço e ordem:
   - **Onda 0:** bloqueia o deploy.
   - **Onda 1:** antes de qualquer uso comercial.
   - **Onda 2:** qualidade e manutenção.
   - Marque o que depende de decisão sua.
8. Perguntas para o usuário, cada uma com opções e a sua recomendação.
9. Hipóteses não confirmadas.
10. Apêndice: comandos rodados e resultados.

**Aceite:** nenhuma hipótese H1 a H18 ficou sem resolução; nenhum achado sem evidência fora da seção de hipóteses; a tabela de cobertura está preenchida.

---

## 7. Quando parar

Siga sem perguntar. Pare e escreva o motivo em `docs/revisao/BLOQUEIO.md` somente se:

- uma etapa exigir um comando proibido pela seção 2;
- o ambiente impedir ler uma parte essencial do repositório;
- você encontrar um segredo real versionado (registre só o local e pare de ler aquele arquivo).

Ao terminar, responda com o veredito do item 1 do relatório e o caminho do arquivo.
