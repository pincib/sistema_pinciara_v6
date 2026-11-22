# Etapa 5 — Backend: Arquitetura e Qualidade [Review]

## Achados

### A-5.1 — Ativar/desativar módulo sem transação e sem auditoria (H8)
- **Severidade:** Alto
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `apps/api/src/nucleo/modulos.registry.ts:162-245`
- **O que está errado:** `ModulosRegistryService.ativar` e `desativar` gravam em `modulos_ativos` fora de transação e sem chamar `AuditoriaService.registrar`.
- **Cenário de falha:** Gestor ativa ou desativa módulo inteiro do sistema sem deixar rastro na trilha de auditoria.
- **Evidência:** `modulos.registry.ts:162-245`.
- **Spec:** `01_brain_system.md` §4.1, §8.
- **Como corrigir (não aplicar):** Envolver em transação e registrar `antes`/`depois` via `AuditoriaService.registrar`.
- **Esforço:** P

### A-5.2 — `removerQuadro` faz hard delete sem lixeira e auditoria sem `antes` (H13)
- **Severidade:** Alto
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `apps/api/src/produtividade/kanban/kanban.service.ts:141-160`
- **O que está errado:** Executa `tx.deleteFrom("kanban_quadros")` (exclusão física definitiva, sem lixeira) e registra auditoria sem snapshot `antes`.
- **Cenário de falha:** Quadro Kanban apagado por engano não pode ser restaurado pela lixeira nem reconstruído pela auditoria.
- **Evidência:** `kanban.service.ts:141-160`.
- **Spec:** `03_context.md` §5.16.
- **Como corrigir (não aplicar):** Migrar para soft delete (`deletado_em`) integrado à lixeira e passar `antes` na auditoria.
- **Esforço:** M

### A-5.3 — Código morto `to_regclass` em tabelas permanentes + `cancelado` vs `estornado` (H12)
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `apps/api/src/financeiro/baixas/baixas.service.ts:226-247` e outros 8 arquivos (`cobrancas.repository.ts:108,258`, `pessoas.repository.ts:323`, `anexos.voter.ts:69`, `imoveis.repository.ts:613`, `importacoes.repository.ts:298`, `contratos.repository.ts:458`, `campos-personalizados.repository.ts:169`, `exportacoes.service.ts:230`)
- **O que está errado:** Checagens `SELECT to_regclass('public.<tabela>')` residuais de etapas anteriores quando as tabelas ainda não existiam adicionam queries extras desnecessárias (ex.: a cada estorno de baixa).
- **Cenário de falha:** Overhead de round-trip SQL desnecessário em caminhos quentes.
- **Evidência:** `baixas.service.ts:226-247` e demais locais listados.
- **Spec:** Sem regra escrita.
- **Como corrigir (não aplicar):** Remover checagens `to_regclass` para tabelas já permanentes no schema.
- **Esforço:** P

### A-5.4 — 3 consultas SQL de guard por requisição sem cache (H14)
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `apps/api/src/nucleo/auth/sessao.guard.ts:88`, `apps/api/src/nucleo/modulos.registry.ts:129-143,275`, `apps/api/src/nucleo/perfis/permissoes.guard.ts:52`, `apps/api/src/nucleo/perfis/permissoes.service.ts:35-53`
- **O que está errado:** Toda requisição autenticada faz 3 round-trips ao PostgreSQL antes do controller: sessão, módulo ativo e permissão do perfil.
- **Cenário de falha:** Latência multiplicada em serverless (Vercel → Supabase) sob uso normal.
- **Evidência:** Arquivos e linhas citados.
- **Spec:** Sem regra escrita.
- **Como corrigir (não aplicar):** Cache em memória com TTL curto (ex.: 10–30s) para `modulos_ativos` e `permissoes_perfil` (invalidado ao alterar módulo/perfil).
- **Esforço:** P

### A-5.5 — SQL/Kysely direto em 28 arquivos `.service.ts`
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** 28 serviços em `apps/api/src` (destaque: `kanban.service.ts` 29 queries, `atualizacao-bimestral.service.ts` 28, `avisos.service.ts` 24, `notas.service.ts` 21, `despesas.service.ts` 19, `manutencoes.service.ts` 19)
- **O que está errado:** Violação parcial da separação `01` §3.1 (SQL no repositório), embora controllers estejam 100% limpos (0 queries) e não haja importação cruzada de repositórios entre módulos.
- **Cenário de falha:** Serviços inchados misturando regra de negócio e SQL.
- **Evidência:** Contagem de queries Kysely em `*.service.ts`.
- **Spec:** `01_brain_system.md` §3.1, §4.1.
- **Como corrigir (não aplicar):** Extrair queries complexas para repositórios apenas ao tocar nesses serviços (sem refatoração em massa desnecessária).
- **Esforço:** G

### A-5.6 — `throw new Error` de regra de negócio em `pessoas.repository.ts`
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `apps/api/src/cadastros/pessoas/pessoas.repository.ts:376`
- **O que está errado:** Lança `new Error("dados_inquilino obrigatório para papel inquilino")` em vez de `DominioErro`, virando HTTP 500.
- **Cenário de falha:** Entrada inválida retorna `500 ERRO_INTERNO` em vez de `422`.
- **Evidência:** `pessoas.repository.ts:376`.
- **Spec:** `01_brain_system.md` §4.1.
- **Como corrigir (não aplicar):** Trocar por `new DominioErro("VALIDACAO", ...)`.
- **Esforço:** P

### A-5.7 — Arquivos > 500 linhas (8 arquivos) e consultas em loop
- **Severidade:** Baixo
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `leads.repository.ts` (1105L), `pessoas.repository.ts` (784L), `leads.service.ts` (715L), `atualizacao-bimestral.service.ts` (653L), `imoveis.repository.ts` (645L), `kanban.service.ts` (637L), `importacoes.service.ts` (556L), `manutencoes.service.ts` (554L); loops com `await` em `imoveis.service.ts`, `importacoes.service.ts`, `configuracoes-cadastros.service.ts`, `placas.service.ts`, `modulos.registry.ts:169-173,212-218`.
- **O que está errado:** Concentração de responsabilidades e potencial N+1 em operações em lote.
- **Cenário de falha:** Manutenção mais difícil e lentidão em importações/lotes.
- **Evidência:** Contagem de linhas da Etapa 0 e inspeção dos loops.
- **Spec:** Sem regra escrita.
- **Como corrigir (não aplicar):** Quebrar incrementalmente ao evoluir esses módulos; substituir loops de `estaAtivo` por query única.
- **Esforço:** M

## Cobertura por módulo (17 módulos de `apps/api/src`)
1. `cadastros`: lido (`pessoas.repository.ts`, `imoveis.repository.ts`, `importacoes.service.ts`) — A-5.3, A-5.6, A-5.7.
2. `financeiro`: lido (`baixas.service.ts`, `repasses.service.ts`, `fechamentos.service.ts`) — A-5.3, A-5.5.
3. `nucleo`: lido (`modulos.registry.ts`, `sessao.guard.ts`, `permissoes.*`) — A-5.1, A-5.4, A-5.3.
4. `produtividade`: lido (`kanban.service.ts`, `agenda.service.ts`) — A-5.2, A-5.5, A-5.7.
5. `operacoes`: amostrado — A-5.5, A-5.7 (`manutencoes.service.ts`).
6. `comercial`: amostrado (`lead.policy.ts`, `leads.*`) — A-5.7.
7. `contratos`: amostrado — A-5.3.
8. `placas`: amostrado — A-5.7.
9. `negocios`: lido (`atualizacao-bimestral.service.ts`) — A-5.5, A-5.7; job idempotente OK.
10. `anexos`: lido (`anexos.module.ts`, `anexos.voter.ts`) — A-5.3.
11. `indicadores`: amostrado — A-5.5.
12. `conciliacao`: amostrado — A-5.5.
13. `avisos`: lido (`avisos.service.ts`) — A-5.5; job idempotente OK.
14. `shared-kernel`: lido (`banco.ts`, `logger.ts`, `filtro-excecoes.ts`) — limpo.
15. `ajuda`: amostrado — enxuto.
16. `integracoes`: amostrado — enxuto.
17. `jobs`: lido (`jobs.controller.ts`) — fino, mas incompleto (ver A-1.1).

## O que está bom
- Zero `: any` / `as any`, zero `TODO`/`FIXME`, zero SQL em controllers, zero importação cruzada de repositórios.
- Jobs existentes (`ciclo-bimestral`, `alertas-vencimento`) são idempotentes e gravam em `jobs_execucoes`.
