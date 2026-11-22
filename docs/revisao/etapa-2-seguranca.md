# Etapa 2 — Segurança [Audit]

## Achados

### A-2.1 — IDOR / bug de namespace em `AnexosVoterService` para leads (`corretor_id` vs `usuarioId`)
- **Severidade:** Alto
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/anexos/anexos.voter.ts:86-97`
- **O que está errado:** Para `entidadeTipo === "lead"`, o voter compara `row.corretor_id !== entrada.usuarioId`. Porém `leads.corretor_id` referencia `pessoas.id`, não `usuarios.id`.
- **Cenário de falha:** Corretor legítimo é bloqueado ao alterar anexos do próprio lead; inversamente, um usuário cujo `usuarios.id` coincida numericamente com o `pessoas.id` de outro corretor consegue alterar/apagar anexos de lead alheio.
- **Evidência:** `apps/api/src/anexos/anexos.voter.ts:86-97`.
- **Spec:** `01_brain_system.md` §11.6, §12.
- **Como corrigir (não aplicar):** Delegar a verificação de escrita de lead para `LeadPolicy.exigirPermissaoEscritaLead`.
- **Esforço:** P

### A-2.2 — `LeadPolicy` vincula corretor por e-mail e tem caminhos fail-open (H7)
- **Severidade:** Alto
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/comercial/lead.policy.ts:32-34, 58-70, 81-83`
- **O que está errado:** (1) `listarCorretoresDoUsuario` (L58-70) vincula usuário a corretor via `lower(coalesce(p.email, '')) = emailLower` quando `pc.usuario_id IS NULL`; (2) `podeEscreverNoLead` (L32-34) retorna `true` se `!params.usuarioId`; (3) `exigirPermissaoEscritaLead` (L81-83) sai sem erro se `!ator.usuarioId && !ator.perfil`.
- **Cenário de falha:** Usuário com `cadastros:escrever` altera o e-mail de uma pessoa corretora sem `usuario_id` para o próprio e-mail e assume escrita nos leads dela; qualquer chamada interna sem `ator` completo passa sem validação.
- **Evidência:** `apps/api/src/comercial/lead.policy.ts:32-34, 58-70, 81-83`.
- **Spec:** `docs/pendencias.md` P10; `01_brain_system.md` §12.
- **Como corrigir (não aplicar):** Exigir exclusivamente `pc.usuario_id = usuarioId` e tornar `podeEscreverNoLead` / `exigirPermissaoEscritaLead` fail-closed.
- **Esforço:** P

### A-2.3 — `falha_login` adquire lock advisory global na tabela `auditoria` (H15 + P9)
- **Severidade:** Alto
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/nucleo/auth/auth.service.ts:68-79`, `apps/api/src/nucleo/auditoria/auditoria.hash.ts:93`
- **O que está errado:** Cada tentativa inválida na rota pública `POST /api/v1/auth/login` grava `falha_login` na cadeia de auditoria sob `pg_advisory_xact_lock(hashtext('public.auditoria'))`. Combinado ao risco aceito P9 (sem rate limit no login), permite inchar a tabela e causar contenção/DoS global em todas as escritas auditadas.
- **Cenário de falha:** Rajada não autenticada em `POST /api/v1/auth/login` → serializa todas as transações de escrita do sistema.
- **Evidência:** `auth.service.ts:68-79` chama `auditoria.registrar`; `auditoria.hash.ts:93` executa `SELECT pg_advisory_xact_lock(hashtext('public.auditoria'))`.
- **Spec:** `docs/pendencias.md` P9 (risco aceito agravado por H15).
- **Como corrigir (não aplicar):** Registrar `falha_login` em log estruturado/métrica ou tabela dedicada fora do lock global da cadeia de auditoria.
- **Esforço:** P

### A-2.4 — `TabelasLivresService` e `KanbanService` sem verificação de autoria (`criado_por`)
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/produtividade/tabelas-livres/tabelas-livres.service.ts:119-179`, `apps/api/src/produtividade/kanban/kanban.service.ts:95-160, 213-248`
- **O que está errado:** Qualquer usuário com `produtividade:escrever` pode editar ou remover tabelas livres, quadros e colunas de outros usuários (diferente de `AgendaService` e `NotasService`).
- **Cenário de falha:** Usuário A apaga ou altera quadro Kanban / tabela livre criada por Usuário B.
- **Evidência:** Ausência de checagem de `criado_por` nos métodos de escrita/exclusão citados.
- **Spec:** `01_brain_system.md` §11.12 (confirmar se o modelo é colaborativo de equipe ou por autor).
- **Como corrigir (não aplicar):** Se colaborativo, documentar explicitamente; caso contrário, restringir alteração/exclusão ao autor ou gestor.
- **Esforço:** P

### A-2.5 — `GET /exportacoes/:listagem` e `GET /anexos/:id/download` gravam na auditoria
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/nucleo/exportacoes/exportacoes.service.ts:202-218`, `apps/api/src/anexos/anexos.service.ts:204-216`
- **O que está errado:** Endpoints `GET` (isentos de CSRF) executam escrita transacional com `pg_advisory_xact_lock` na tabela `auditoria`.
- **Cenário de falha:** Prefetch ou navegação cross-site gera ruído e contenção na cadeia de auditoria.
- **Evidência:** `exportacoes.service.ts:202-218`, `anexos.service.ts:204-216`.
- **Spec:** Boas práticas HTTP/CSRF.
- **Como corrigir (não aplicar):** Manter registro em log estruturado ou converter exportação pesada para `POST` com CSRF.
- **Esforço:** P

### A-2.6 — Padrões `LIKE` sem escape de `%` e `_`
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/cadastros/exportacao/cadastros-exportacao.provider.ts:51-58, 108-115`, `edificios.repository.ts:77-79`, `imoveis.repository.ts:214,229-234`, `pessoa-lixeira-busca.provider.ts:112-114`, `notas.repository.ts:120`
- **O que está errado:** `padrao = '%${q.toLowerCase()}%'` sem escapar `\`, `%`, `_`. Não há SQL injection (parâmetro bindado via Kysely), mas permite wildcard matching arbitrário.
- **Cenário de falha:** Busca por `%` retorna todos os registros e degrada índice/latência.
- **Evidência:** Interpolação direta de `q` em `LIKE` nos arquivos listados. Único `sql.raw` encontrado (`imoveis.repository.ts:621`) usa apenas lista estática interna.
- **Spec:** Sem regra escrita.
- **Como corrigir (não aplicar):** Criar helper `escaparLike(q)` escapando `\`, `%` e `_` com `ESCAPE '\'`.
- **Esforço:** P

### A-2.7 — Lacunas menores em revogação de sessão e lixeira
- **Severidade:** Baixo
- **Confiança:** Confirmado
- **Lente:** Audit
- **Onde:** `apps/api/src/nucleo/usuarios/usuarios.service.ts:175-200`, `apps/api/src/nucleo/lixeira/lixeira.registry.ts:101-168`
- **O que está errado:** (1) `gerarNovaSenhaTemporaria` marca `trocar_senha = true`, mas não chama `sessoesRepo.revogarTodasDoUsuario`; (2) `LixeiraRegistry.restaurar` e `apagarDefinitivo` não checam `modulos.estaAtivo(provedor.modulo)` (ao contrário de `listar` e `esvaziar`).
- **Cenário de falha:** Sessões antigas permanecem ativas até expiração; item de módulo desativado pode ser restaurado/apagado via ID direto.
- **Evidência:** `usuarios.service.ts:175-200` vs L161; `lixeira.registry.ts:101-168`.
- **Spec:** `01_brain_system.md` §11.3, §11.5.
- **Como corrigir (não aplicar):** Revogar sessões ao gerar senha temporária e checar `modulos.estaAtivo` em `restaurar`/`apagarDefinitivo`.
- **Esforço:** P

*(Nota: ausência de `trust proxy` em `app.factory.ts` está registrada em A-8.4.)*

## Tabela resumida de rotas `@SomenteSessao()`

| Rota | Controller | Filtro no serviço | Veredito |
|---|---|---|---|
| `POST /auth/logout`, `GET /auth/sessao`, `POST /auth/trocar-senha` | `AuthController` | Própria sessão | OK |
| `GET/POST/DELETE /lixeira/*` | `LixeiraController` | `podeGerenciar` + `somenteGestor` (`estaAtivo` falta em restaurar/apagar) | Parcial (A-2.7) |
| `GET /busca` | `BuscaController` | `estaAtivo` + `somenteGestor` + permissão | OK |
| `GET /exportacoes/:listagem` | `ExportacoesController` | `estaAtivo` + permissão | Parcial (A-2.5) |
| `GET/POST/DELETE /anexos/*` | `AnexosController` | `AnexosVoterService` (bug em lead) | Falha (A-2.1) |
| `GET/PUT/POST /avisos/*` | `AvisosController` | `req.usuario.id` | OK |
| `GET/PUT /ajuda/*` | `AjudaController` | `req.usuario.id` | OK |
| `GET /indicadores/inicio` | `IndicadoresController` | `{ id, perfil }` | OK |
| `POST /agenda/token/revogar` | `AgendaController` | `req.usuario.id` | OK |

## O que está bom
- Token de sessão e token ICS de 32 bytes `base64url` armazenados como SHA-256 (`sessoes.repository.ts:28-30`, `agenda.service.ts:54-56`); cookie `httpOnly`, `sameSite: "lax"`, `secure` em produção, 12h.
- CSRF com `timingSafeEqual` em todas as mutações (`sessao.guard.ts:97-102`); `CRON_SECRET` vazio rejeitado (`sessao.guard.ts:42`).
- CPF/CNPJ mascarado em busca, exportações e auditoria; `FiltroExcecoesGlobal` não vaza stack/SQL; `magic-bytes.ts` valida anexos.

## Arquivos lidos
`app.factory.ts`, `filtro-excecoes.ts`, `auth.*`, `sessao.guard.ts`, `sessoes.repository.ts`, `permissoes.guard.ts`, `usuarios.service.ts`, `auditoria.*`, `lixeira.*`, `busca.*`, `exportacoes.*`, `cadastros-exportacao.provider.ts`, `lead.policy.ts`, `anexos.*`, `magic-bytes.ts`, `agenda.*`, `notas.service.ts`, `tabelas-livres.service.ts`, `kanban.service.ts`, `jobs.controller.ts`, `ajuda.controller.ts`, `avisos.controller.ts`, `indicadores.controller.ts`.
