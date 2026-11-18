# Etapa 6.5 — Contatos inválidos, correção e promoção

## Resumo
Implementada a fila `GET /api/v1/comercial/contatos-invalidos` com avaliação das 4 regras (`nome`, `contato_valido`, `portal`, `imovel`), correção de dados via `PATCH /api/v1/leads/:id` e alias `POST /api/v1/leads/:id/corrigir` preservando `etapa`, `corretor_id` e SLA, promoção `POST /api/v1/leads/:id/promover` (`contato -> lead`), e geração transacional idempotente de pessoa `inquilino` com `pendente = true` ao mover um lead para a etapa `ganho`.

## Entregas principais
- **Migração `0035_lead_inquilino` (`apps/api/db/migrations/0035_lead_inquilino.ts`):** adiciona `leads.inquilino_pessoa_id` (`REFERENCES public.pessoas(id) ON DELETE SET NULL`).
- **Domínio e API (`LeadsRepository`, `LeadsService`, `LeadsController`, `ComercialController`, `MANIFESTO_COMERCIAL`):**
  - `GET /api/v1/comercial/contatos-invalidos` (`comercial.ler`).
  - `POST /api/v1/leads/:id/corrigir` e `PATCH /api/v1/leads/:id` (`comercial.escrever`).
  - `POST /api/v1/leads/:id/promover` (`comercial.escrever`).
  - `LeadsService.transicionarEtapa(..., "ganho")` invoca `PessoasService.criarNaTransacao` criando `inquilino` pendente (`pendente: true`, `imovel_referencia_id` = imóvel prioridade 1, `portal_origem_id`).

## Verificação
- `pnpm db:migrar`: `0035_lead_inquilino` aplicada.
- `pnpm qualidade`: Biome, TypeScript, 101 testes (`test/integracao/0041_contatos_invalidos_promocao_ganho.test.ts` e toda a suíte) e `check-no-float` aprovados.
