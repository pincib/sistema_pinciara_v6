# Pendências e contradições — Plataforma Pinciara v6

> Registro vivo de decisões pendentes (`03_context.md` §12, `02_roadmap.md` §15) e contradições encontradas entre os documentos de `docs/v6/`.
> Regra de prevalência (`04_prompt_orquestrador.md` §1): `03` §1.3 > `03` §12 (padrão) > `01` (estrutura, banco, rotas) > `02` (ordem, testes, entregas).

---

## 1. Pendências de decisão (`03` §12 e `02` §15)

| Id | Descrição | Bloqueia | Regra padrão usada | Responsável | Estado |
|---|---|---|---|---|---|
| P1 | Base do repasse e incidência da taxa de administração (multa e juros vão ao proprietário) | 4.7 | Base = valor pago − rubricas não repassáveis (com multa e juros); taxa incide só sobre o aluguel; IRRF sobre (base − taxa) | Usuário | Aberta |
| P2 | Tabela de IRRF vigente (referência v5 de `2024-02-01`, sem 2025/2026 validados) | 4.8 | Usar tabela da v5 marcada como "a validar com contador" | Usuário / Contador | Aberta |
| P3 | Tipo de conta do Google Drive para anexos (Shared Drive / Google Workspace vs OAuth da conta do usuário) | 2.5 (Drive real) | Implementar interface `ArmazenamentoAnexos` e `MemoriaArmazenamento` em memória até decisão | Usuário | Aberta |
| P4 | Upload de anexos até 10 MB vs limite de ~4,5 MB do corpo na Vercel | 2.5 | Upload direto do navegador ao Drive via sessão resumable (`01` §11.6) | Arquitetura (`01`) | Padrão definido |
| P5 | Frequência dos jobs na Vercel (plano gratuito tem cron diário; SLA é de 1 hora) | 6.4 (frequência), 12.3 | Processar SLA ao abrir a tela de rodízio e nos fluxos + job diário | Usuário | Aberta |
| P6 | Planos pagos na Vercel e no Supabase antes de uso comercial | 12.4 | Gratuito apenas durante desenvolvimento; confirmar termos e contratar pago antes do uso comercial | Usuário | Aberta |
| P7 | Backup externo no Google Drive (quando e como automatizar) | 12.5 | Definir e implementar após primeiro deploy; na etapa 1.8 fica apenas dump/restore local | Usuário | Aberta |
| P8 | Escopo da fase 13 (segurança final: 2FA, rate limit, LGPD completa, criptografia, HSTS, backup cifrado) | 13 | Não construir sem definição explícita do usuário | Usuário | Aberta |
| P9 | Limite de tentativas de login (decidido: sem limite nesta versão) | 11.4 (registro de risco) | Sem limite nesta versão; auditar `falha_login`; revisitar antes de uso público | Usuário / Segurança | Risco aceito |
| P10 | Escrita de leads pelo corretor (lê todos, decide se edita todos ou só os próprios) | 6.7 | Corretor lê todos, escreve apenas nos próprios; gestor edita todos | Usuário | Aberta |
| P11 | Caução: regra de devolução e correção monetária | 3.2, 3.4 | Exibir texto "regra a definir" na tela; sem cálculo automático | Usuário | Aberta |
| P12 | Taxa mínima de administração (havia na v3) | 4.7 | Sem taxa mínima; apenas percentual sobre o aluguel | Usuário | Aberta |
| P13 | Sino e e-mail (decidido: e-mail fora; apenas sino in-app) | 9.4 | Apenas sino in-app; sem configuração ou envio de e-mail | Usuário | Resolvida |
| P14 | Gráficos além dos mínimos necessários nos dashboards | 10.13 | Conjunto aprovado de 2 a 3 gráficos por painel (Início por perfil; Financeiro, Comercial e Administrativo 3 gráficos cada para gestor) | Usuário | Resolvida |
| P15 | Lista exata de novos gráficos dos dashboards (layout bklit.com) | 10.13 | Aprovados em 2026-11-19: Início adaptado por perfil; Financeiro (Previsto x Atrasado, Composição R$, Taxas %); Comercial (Funil 7 etapas, SLA 1º contato, Desfecho/Conversão); Administrativo (Carteira de imóveis, Carga operacional aberta, Cadastros pendentes) | Usuário | Resolvida |
| P16 | Domínio final de produção | 12.1 | Usar domínio gratuito `*.vercel.app` inicialmente | Usuário | Aberta |
| P17 | Leitura linha a linha de partes secundárias da v3/v4/v5 feitas por inventário | Fase 4 (opcional) | Seguir regras consolidadas em `03` §5 e §1.3 | Usuário | Aberta |
| P18 | Google Agenda (havia na v4) | — | Fora desta versão; apenas feed ICS com token revogável | Usuário | Resolvida |
| P19 | DIMOB e RPS (havia na v5) | 5.4 (adiado) | Fora da v6 até validação do leiaute oficial (pós-versão) | Usuário | Resolvida (adiado) |

---

## 2. Contradições encontradas entre documentos de `docs/v6/`

| Id | Onde diverge | Regra escolhida (pela prevalência) | Motivo / Referência |
|---|---|---|---|
| C1 | Vínculo do card de Kanban: `01` §8.9 e `02` 8.1 citam `imovel_id` opcional; `03` §1.3, §4.7 e §6 determinam vínculo opcional a **lead ou contrato** | `kanban_cards` terá `lead_id` e `contrato_id` opcionais (sem `imovel_id` da v5) | `03` §1.3 prevalece sobre `01` e `02` |
| C2 | Excedente na baixa: `03` §1.3 e §5.5 dizem "crédito no próximo mês"; `01` §8.6 e `02` 4.4 dizem apenas "fica registrado, não entra no repasse" | Registrar o excedente como crédito do contrato para abatimento na próxima cobrança, sem entrar na base do repasse | `03` §1.3 prevalece; detalhar tabela/campo de crédito na etapa 4.4 |
| C3 | Viewport / E2E: `01` §3 (`e2e/`) e §12 citam `375 px`; `03` §1.1, §1.3, §3.6 e `02` §10 determinam **desktop apenas (≥ 1280 px)** | Validar layout e E2E em desktop (`≥ 1280 px`), sem requisito mobile de 375 px | `03` §1.3 e `02` §10 prevalecem |
| C4 | Estorno após repasse transferido: `02` 4.5, `03` §5.5 e `01` §11.7 recusam estorno se repasse já foi `transferido`; `01` §9.5 cita repasse negativo após transferência | Recusar estorno quando o repasse vinculado já estiver `transferido` | Consenso entre `03` §5.5, `02` 4.5 e `01` §11.7 |
| C5 | Imóvel de referência do proprietário: `03` §6 cita relação obrigatória "imóvel de referência" no papel Proprietário; `01` §8.2 exige `imovel_referencia_id` só em `pessoa_inquilino` e trata proprietário via `imovel_proprietarios` (deferred) | `imovel_proprietarios` garante que todo imóvel tem ≥ 1 proprietário ativo (10000 pb); criação inline cria imóvel + proprietário na mesma transação; proprietário sem imóvel fica `pendente` | `01` §8.2 e §9.1 compatibilizam o fluxo de criação |
| C6 | Trava de mês fechado em `anexos`: `01` §8.6 inclui `anexos` (quando ligado a despesa); `02` 4.11 lista apenas tabelas financeiras principais | Incluir bloqueio de alteração/exclusão de anexo vinculado a despesa de mês fechado na etapa 4.11 | Maior proteção ao fechamento (`01` §8.6) |
| C7 | Contagem de etapas da Fase 11: `02` §17 lista `11.1–11.4`, mas o corpo do roadmap inclui `11.5 Auditoria final do repositório` | Executar todas as etapas `11.1` a `11.5` | `02` corpo do roadmap detalha `11.5` |
| C8 | Ordem 4.4 e 4.6: `02` §16 aponta 4.6 (`razao`) como pré-requisito de 4.4 (`baixas`), mas a ordem numérica é 4.4 → 4.5 → 4.6 | Seguir a ordem numérica preparando a tabela/inserção básica do razão em 4.4 e completando hash encadeado e triggers em 4.6 conforme `02` 4.4 e §16 | Compatibilização explícita em `02` 4.4 |
| C9 | Skills de estilo (`caveman`, `ultracave`, `ponytail`): `02` §12.2 e `04` §10 excluem `caveman` e `ponytail` (estilo), mas o usuário as invocou explicitamente no comando `/goal` | Aplicar `ultracave` no estilo das respostas em chat (preservando código, docs, commits e perguntas em português claro) e `ponytail` na minimalidade do código, sem violar formato de commit `etapa <id>: <título>` nem critérios de aceite | Instrução explícita do usuário neste turno |
| P20 | Repositório Git aninhado em `docs/v6/.git` (`origin`: `https://github.com/pincib/sistema_pinciara_v6.git`) impede rastrear `docs/v6/02_roadmap.md` diretamente no repositório raiz sem remover `.git` interno | Mantido `docs/v6/.git` intacto (sem remoção destrutiva); `docs/v6` não foi adicionado como submódulo quebrado no repositório raiz até decisão do usuário | Preservação de repositório existente do usuário |

