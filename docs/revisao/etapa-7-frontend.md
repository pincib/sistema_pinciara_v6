# Etapa 7 — Frontend: Revisão Técnica [Review]

## Achados

### A-7.1 — CSP `style-src 'self'` bloqueia `<style>` injetado pelo Tiptap/ProseMirror e estilos inline (H6)
- **Severidade:** Alto
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `vercel.json:28`, `apps/web/src/produtividade/tabs/NotasTab.tsx:52-59`
- **O que está errado:** `useEditor({ extensions: [StarterKit] })` não passa `injectCSS: false`, injetando `<style>` inline no `<head>` em runtime — bloqueado por `style-src 'self'` na Vercel (consolidado com A-8.3, que também mapeou 472 `style={{...}}` em `apps/web/src`).
- **Cenário de falha:** Editor de notas perde estilos em produção na Vercel.
- **Evidência:** `NotasTab.tsx:52-59`, `vercel.json:28`.
- **Spec:** `01_brain_system.md` §14.
- **Como corrigir (não aplicar):** Configurar `injectCSS: false` no `useEditor` e importar o CSS estático pelo Vite (ou ajustar CSP conforme A-8.3).
- **Esforço:** P

### A-7.2 — Cliente HTTP sem tratamento centralizado de `401` e `JSON.parse` sem `try/catch`
- **Severidade:** Alto
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `apps/web/src/api/cliente.ts:74-101`
- **O que está errado:** (1) Não intercepta `401` para invalidar sessão e redirecionar ao `/login` quando o cookie expira; (2) `JSON.parse(texto)` (L87) não tem `try/catch`, lançando `SyntaxError` em respostas HTML de 502/504 da Vercel.
- **Cenário de falha:** Sessão expira → usuário recebe erro cru em vez de ir para `/login`; 502 da Vercel quebra o tratamento de erro.
- **Evidência:** `cliente.ts:74-101`.
- **Spec:** `03_context.md` §3.
- **Como corrigir (não aplicar):** Adicionar handler global para `401` e envolver `JSON.parse` em `try/catch` devolvendo `ErroApiCliente`.
- **Esforço:** P

### A-7.3 — 3 chamadas `fetch` diretas escapam do cliente HTTP centralizado
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `apps/web/src/cadastros/cadastrosApi.ts:438`, `apps/web/src/operacoes/operacoesApi.ts:301`, `apps/web/src/produtividade/produtividadeApi.ts:316`
- **O que está errado:** Exportações CSV/XLSX usam `fetch(...)` direto em vez de helper centralizado em `cliente.ts`, perdendo tratamento de `ErroApiCliente` e `401/403`.
- **Cenário de falha:** Sessão expirada durante download de CSV não dispara o fluxo padrão de erro/login.
- **Evidência:** Arquivos e linhas citados.
- **Spec:** Sem regra escrita.
- **Como corrigir (não aplicar):** Criar `baixarArquivoApi(caminho, nomeArquivo)` em `apps/web/src/api/cliente.ts`.
- **Esforço:** P

### A-7.4 — `useEffect` de carregamento sem `AbortController`
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** Maioria das páginas/abas (ex.: `KanbanTarefasTab.tsx:62-64`, `NotasTab.tsx:75-77`, `AgendaTab.tsx:50-52`); apenas `BuscaGlobalDialog.tsx:78` usa `AbortController`
- **O que está errado:** `cliente.ts:55,79` já aceita `signal?: AbortSignal`, mas as telas não cancelam requisições anteriores ao trocar filtros/abas rapidamente.
- **Cenário de falha:** Resposta lenta de filtro anterior sobrescreve resultado mais recente.
- **Evidência:** `KanbanTarefasTab.tsx:62-64`, `NotasTab.tsx:75-77`, `AgendaTab.tsx:50-52`.
- **Spec:** Sem regra escrita.
- **Como corrigir (não aplicar):** Passar `AbortController` nos `useEffect` de busca/listagem.
- **Esforço:** M

### A-7.5 — Lacunas funcionais e promessas sem `.catch()` em Produtividade (H16)
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `apps/web/src/produtividade/tabs/NotasTab.tsx:213,221-240`, `apps/web/src/produtividade/tabs/AgendaTab.tsx:86-95,204`
- **O que está errado:** (1) `NotasTab` não restaura nota da lixeira nem arquiva, e tem `.then(...)` sem `.catch()` (L213, L231); (2) `AgendaTab` não edita eventos, a visão `"semana"` (L94) retorna `true` para todos os eventos sem filtrar pela semana, e a exclusão (L204) não tem `ConfirmacaoDialog` nem `.catch()`. *(Nota: a parte de H16 sobre Kanban sem dnd-kit foi **refutada** — `KanbanTarefasTab.tsx:11,222` usa `KanbanDnd` com `@dnd-kit/core` + `<select>` acessível.)*
- **Cenário de falha:** Visão "semana" da Agenda exibe todos os eventos; exclusão acidental sem confirmação; erro de rede gera unhandled rejection.
- **Evidência:** `NotasTab.tsx:213,221-240`, `AgendaTab.tsx:86-95,204`.
- **Spec:** `02_roadmap.md` 10.11.
- **Como corrigir (não aplicar):** Corrigir filtro semanal da Agenda, adicionar confirmação + `.catch()`, e expor ações de restaurar/arquivar em Notas.
- **Esforço:** P

### A-7.6 — Tratamento de conflito `409` restrito a 2 telas
- **Severidade:** Médio
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `apps/web/src/produtividade/tabs/NotasTab.tsx:108-117`, `apps/web/src/produtividade/tabs/KanbanTarefasTab.tsx:93-102` (tratado apenas em `PlacasPage.tsx:179,208` e `NegociosPage.tsx:115`)
- **O que está errado:** Telas com `versao` otimista além de Placas e Negócios não oferecem recarga guiada ao receber `409 CONFLITO_VERSAO`.
- **Cenário de falha:** Edição concorrente exibe erro genérico sem botão de recarregar.
- **Evidência:** `NotasTab.tsx:108-117`, `KanbanTarefasTab.tsx:93-102`.
- **Spec:** `03_context.md` §3.
- **Como corrigir (não aplicar):** Padronizar tratamento de `409` no componente/helper de mutação.
- **Esforço:** P

### A-7.7 — Arquivos > 300 linhas (39 arquivos) e `VitrineDesignPage` não lazy
- **Severidade:** Baixo
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `apps/web/src/app/App.tsx:13` (`VitrineDesignPage` importada estaticamente); maiores telas: `PlacasPage.tsx` (795), `ImovelFormPage.tsx` (782), `ComercialPage.tsx` (689), `CobrancasTab.tsx` (648), `App.tsx` (643)
- **O que está errado:** `VitrineDesignPage.tsx` (403L) entra no bundle inicial em vez de ser lazy; várias telas concentram formulário, estado e renderização em um único arquivo.
- **Cenário de falha:** Bundle inicial ligeiramente maior e manutenção mais custosa.
- **Evidência:** `App.tsx:13`, contagem de linhas da Etapa 0.
- **Spec:** Sem regra escrita.
- **Como corrigir (não aplicar):** Converter `VitrineDesignPage` para `lazy()`.
- **Esforço:** P

### A-7.8 — `ConfirmacaoDialog` não restaura foco ao fechar
- **Severidade:** Baixo
- **Confiança:** Confirmado
- **Lente:** Review
- **Onde:** `apps/web/src/design/componentes/ConfirmacaoDialog.tsx:31-49`
- **O que está errado:** Diferente de `Drawer.tsx:15,25,39-41`, `ConfirmacaoDialog` não salva nem restaura `document.activeElement` ao fechar.
- **Cenário de falha:** Usuário de teclado perde a posição de foco após fechar o diálogo.
- **Evidência:** `ConfirmacaoDialog.tsx:31-49`.
- **Spec:** WCAG 2.2 / `03_context.md` §3.
- **Como corrigir (não aplicar):** Replicar o padrão de restauração de foco do `Drawer.tsx`.
- **Esforço:** P

## Cobertura por pasta de `apps/web/src`
`app/` (lido), `api/` (lido), `design/` (lido), `shell/` (amostrado), `cadastros/` (amostrado), `financeiro/` (amostrado), `comercial/` (amostrado), `contratos/` (amostrado), `placas/` (amostrado), `operacoes/` (amostrado), `produtividade/` (lido), `negocios/` (amostrado), `conciliacao/` (amostrado), `integracoes/` (amostrado), `dashboards/` & `graficos/` (amostrado), `ajuda-avisos/` & `nucleo/` (amostrado).

## O que está bom
- Dinheiro trafega como `string` de centavos e formata com `formatarReais(BigInt(...))` de `@pinciara/shared`; datas usam `America/Sao_Paulo`.
- Zero `dangerouslySetInnerHTML`; todos `target="_blank"` / `window.open` usam `noopener,noreferrer`; `localStorage` sem segredos/tokens.
- Acessibilidade sólida em `Toast` (`aria-live="polite"`), `EstadosEFaixas` (`aria-busy`, `role="alert"`), `KanbanDnd` (`KeyboardSensor` + `<select>`).

## Arquivos lidos
`cliente.ts`, `App.tsx`, `formatadores.ts`, `Drawer.tsx`, `ConfirmacaoDialog.tsx`, `EstadosEFaixas.tsx`, `Toast.tsx`, `KanbanDnd.tsx`, `cadastrosApi.ts`, `operacoesApi.ts`, `produtividadeApi.ts`, `KanbanTarefasTab.tsx`, `NotasTab.tsx`, `AgendaTab.tsx`, `ContratoFichaPage.tsx`, `ProprietarioNegociosPainel.tsx`, `index.html`, `vercel.json`.
