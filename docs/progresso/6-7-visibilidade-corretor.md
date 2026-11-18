# Etapa 6.7 — Visibilidade do corretor (LeadPolicy)

## Resumo
Implementada e revisada contra IDOR a política centralizada `LeadPolicy` (`apps/api/src/comercial/lead.policy.ts`): qualquer usuário com permissão `comercial.ler` consulta todos os leads e links `wa.me`, enquanto mutações em leads e follow-ups (edição, correção, etapa, perda, reativação, interações, follow-ups, conclusão/cancelamento e registro WhatsApp) exigem que o usuário autenticado seja o corretor responsável (por `pessoa_corretor.usuario_id` ou fallback por e-mail) ou possua `comercial.gerenciar` / perfil `gestor`, sob bloqueio transacional `FOR UPDATE` antes de qualquer alteração. Também adicionado `usuario_id` opcional em `DadosCorretorSchema` e `PessoasRepository`.

## Entregas principais
- **Policy central (`apps/api/src/comercial/lead.policy.ts`):** `podeEscreverNoLead`, `atorComercialDe`, `LeadPolicy.exigirPermissaoEscritaLead` e `exigirPermissaoEscritaPorFollowUp`.
- **Vinculação de corretor (`packages/shared/src/pessoas.schemas.ts`, `PessoasRepository`):** suporte a `dados_corretor.usuario_id` opcional na criação/edição de pessoas com papel `corretor` (restrito a quem tem `cadastros.escrever`).
- **Segurança IDOR (`LeadsService`):** todas as rotas de escrita em leads e follow-ups passam pela verificação da `LeadPolicy` dentro da transação após `FOR UPDATE`, eliminando condições de corrida (TOCTOU).

## Verificação
- `pnpm qualidade`: Biome, TypeScript, 105 testes (`test/unit/lead-policy.test.ts`, `test/integracao/0043_visibilidade_corretor.test.ts` cobrindo leitura liberada + bloqueio `403` em todas as rotas de escrita de corretor B por corretor A + permissão de dono e gestor) e `check-no-float` aprovados.
