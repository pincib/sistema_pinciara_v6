# Achados fora do escopo (não corrigidos nesta passada)

Conforme regra 4.4, bugs de lógica e falhas de ambiente pré-existentes são registrados aqui sem alteração de comportamento.

1. **Docker Desktop / PostgreSQL local (porta 5436) parado** — Etapa 0
   - **Sintoma:** `pnpm test` falhou na suíte `apps/api` (`ECONNRESET` / `ECONNREFUSED 127.0.0.1:5436`) e em `tools/backup-restaurar.test.ts` (`ECONNREFUSED`).
   - **Escopo:** Ambiente local; `packages/shared` (28/28), `apps/web` (43/43), `tools` sem banco (6/6) e `pnpm test:e2e` (20/20) passaram.

2. **Link "Ver todos os avisos" no sino aponta para rota inexistente** — `apps/web/src/shell/SinoAvisos.tsx:141`
   - **Cenário:** O link do popover aponta para `/ajuda?aba=avisos`, enquanto a rota real de avisos em `App.tsx:616` é `/avisos`.

3. **Botão Salvar ativo sem permissão de escrita na ficha de pessoa** — `apps/web/src/cadastros/PessoaFichaPage.tsx:314`
   - **Cenário:** Na rota `/cadastros/pessoas/:id` (`GuardaRota` com `acao="ler"`), o usuário sem permissão `cadastros.escrever` vê o botão de salvar habilitado até a API responder 403.

4. **Promises `.then()` sem `.catch()` em ações de UI** — múltiplos arquivos
   - `apps/web/src/comercial/LeadFichaPage.tsx:509` (`alterarStatusFollowUpApi`)
   - `apps/web/src/operacoes/tabs/ManutencoesTab.tsx:430,443` (iniciar/concluir manutenção)
   - `apps/web/src/operacoes/tabs/VistoriasTab.tsx:231` (`buscarVistoriaApi`)
   - `apps/web/src/produtividade/tabs/KanbanTarefasTab.tsx:332` (`atualizarChecklistCardApi`)
   - `apps/web/src/produtividade/tabs/NotasTab.tsx:345` (`restaurarVersaoNotaApi`)
   - `apps/web/src/produtividade/tabs/TabelasLivresTab.tsx:251` (`exportarCsvTabelaLivreApi`)
   - **Cenário:** Se a API falhar nessas ações, gera `unhandledRejection` silenciosa em vez de notificar via toast.

5. **Carregamento em cascata no `ComercialPage.tsx:106-118`**
   - **Cenário:** Dispara 7 requisições em `Promise.all` ao abrir `/comercial`, mesmo quando o usuário só usa a aba Funil.
