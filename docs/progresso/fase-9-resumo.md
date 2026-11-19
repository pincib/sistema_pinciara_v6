# Resumo da Fase 9 — Negócios, Avisos, Ajuda e Jobs

## Módulos e Migrações Entregues
- **9.1 Atualização bimestral (`0046_negocios_atualizacao.ts`, `NegociosModule`, `JobsModule`):** ciclos configuráveis (padrão 60 dias) com índice único parcial para ciclo aberto, cartões em 4 colunas (`atualizar`, `contatado`, `atualizado`, `retirado`) com trava otimista `versao` (`409`), job cron idempotente `POST /jobs/ciclo-bimestral` protegido por `CRON_SECRET`, inativação transacional de imóveis ao retirar proprietário com recusa `IMOVEL_COM_CONTRATO_ATIVO` sem efeitos colaterais e reativação individual de imóveis sem retorno automático.
- **9.2 WhatsApp do proprietário:** link codificado `https://wa.me/...?text=...` com DDI `55` e DDD editáveis reutilizando `ModelosMensagemService` e `montarLinkWaMe`, versionamento e restauração original de `atualizacao_bimestral`, além de registro manual em `negocios_contatos` que sugere movimentação sem mover o cartão automaticamente.
- **9.3 Quadro de placas:** exposição em `/negocios/placas/quadro` das 5 colunas (`minimo`, `estoque`, `a_fazer`, `utilizadas`, `manutencao`) com cálculo exato de faltas por material e dimensões, mais alias `POST /negocios/placas/:id/mover` delegando integralmente a `PlacasService.mover`.
- **9.4 Avisos (sino) e alertas (`0047_avisos.ts`, `AvisosModule`):** avisos com `UNIQUE (usuario_id, origem_chave)`, preferências exclusivamente de sino (sem e-mail nesta versão), isolamento estrito por `usuario_id`, marcação individual/lote e cron idempotente `POST /jobs/alertas-vencimento` gravando execuções em `jobs_execucoes`.
- **9.5 Ajuda dentro do sistema (`0048_ajuda.ts`, `AjudaModule`):** guia do contrato ao repasse com marcas individuais `"já vi"`, glossário com os 13 termos técnicos e `"regra a definir"` nas pendências e exemplo numérico calculado pelas mesmas funções reais de domínio financeiro e tributário (`pro-rata`, `encargos`, `regra-base`, `IrrfService`).

## Qualidade e Testes
- Cobertura TDD adicionada em `0055_negocios_atualizacao.test.ts` a `0059_ajuda_guia.test.ts`, todas as rotas declaradas e validadas em `rotas-permissoes.test.ts`.
- Última execução completa de `pnpm qualidade` após 9.5: `121` testes passando (`shared` `28` + `api` `83` em `69` arquivos + `web` `3` + `tools` `7`) e `check-no-float` limpo.
