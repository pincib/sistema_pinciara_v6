# Testes alterados — Refino Frontend

Registro de todas as atualizações em asserções de teste conforme regra 4.5 (nenhuma asserção enfraquecida).

| Etapa | Arquivo | Antes | Depois | Motivo |
|---|---|---|---|---|
| 2 | `apps/web/src/design/componentes.test.tsx` | `/Nenhum registro encontrado/i` | `/Ainda não há registros/i` | Texto padrão de `EstadoTela` vazio alterado na Etapa 2 |
| 2 | `apps/web/src/comercial/comercial.test.tsx` | `/Você conversou pelo WhatsApp com este lead/i` | `/O contato pelo WhatsApp foi realizado\?/i` | Unificação para tratamento impessoal (decisão 1) |
| 2 | `apps/web/src/cadastros/cadastros.test.tsx` | `/Cadastrar novo proprietário inline/i`, `/Nome do proprietário inline/i` | `/^Novo proprietário$/i`, `/Nome do proprietário/i` | Remoção do jargão `inline` na UI |
| 2 | `e2e/cadastros.spec.ts` | `/Cadastrar novo proprietário inline/i`, `/Nome do proprietário inline/i` | `/^Novo proprietário$/i`, `/Nome do proprietário/i` | Remoção do jargão `inline` na UI |
| 2 | `apps/web/src/placas/placas.test.tsx` | `/Coluna À Fazer/i` | `/Coluna A fazer/i` | Correção de crase antes de verbo |
| 2 | `apps/web/src/produtividade/produtividade.test.tsx` | `/Gerar \/ revogar link ICS/i` | `/Gerar ou revogar link de calendário/i` | Remoção do jargão técnico `ICS` na UI |
| 2 | `e2e/esqueleto-desktop.spec.ts` | `/Shell de Navegação Desktop/i` | `/Navegação desktop/i` | Remoção de jargão `Shell` e Title Case |
| 2 | `apps/web/src/comercial/comercial.test.tsx` | `/LD00001 — Carlos Interessado/i` | `/LD00001 · Carlos Interessado/i` | Substituição do travessão longo por ponto mediano |
| 2 | `apps/web/src/design/componentes.test.tsx` | `/Sistema de Design — Plataforma Pinciara/i` | `/^Sistema de Design$/i` | Remoção de travessão longo no título da vitrine |
| 2 | `e2e/comercial.spec.ts` | `/LD00001 — Carlos Interessado/i` | `/LD00001 · Carlos Interessado/i` | Substituição do travessão longo por ponto mediano |
| 2 | `e2e/esqueleto-desktop.spec.ts` | `/Sistema de Design — Plataforma Pinciara/i` | `/^Sistema de Design$/i` | Remoção de travessão longo no título da vitrine |
| 2 | `e2e/placas.spec.ts` | `/Placas e Quadro de Estoque/i` | `/^Placas$/i` | Remoção de Title Case e redundância no título de Placas |
