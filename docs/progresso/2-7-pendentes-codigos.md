# Etapa 2.7 — Fila de pendentes, conclusão e busca por código

**Data:** 2026-11-17 · **Commit:** ver `git log --grep="etapa 2.7"`

## O que foi feito
- Criada fila de pendências `GET /api/v1/cadastros/pendentes` (`CadastrosConsultaController` / `CadastrosConsultaService`), listando pessoas e imóveis com `pendente = true`, seus motivos específicos de pendência e CPF/CNPJ mascarado.
- Implementada conclusão de pendências com revalidação completa (CPF/CNPJ, contato válido, campos personalizados e soma 10000 pb de proprietários), trava de versão e auditoria em:
  - `POST /api/v1/pessoas/:id/concluir` (`PessoasController` / `PessoasService`)
  - `POST /api/v1/imoveis/:id/concluir` (`ImoveisController` / `ImoveisService`)
- Garantida marcação de selo `pendente: true` na busca global (`ItemBuscaGlobalDto`) para registros pendentes e adicionados filtros explícitos de exclusão de pendentes nas consultas operacionais (`PessoasRepository.contarCorretoresElegiveisRodizio`, `ImoveisRepository.contarElegiveisIndicadores`).
- Implementado `GET /api/v1/cadastros/codigos/:codigo` usando provedores extensíveis em `BuscaService.buscarPorCodigo` (respeitando módulo ativo, permissão e mascaramento LGPD), buscando com exatidão pessoas, edifícios, imóveis (código atual e histórico de códigos), placas, e pronto para contratos e leads assim que registrados pelos respectivos módulos.
- Extraído utilitário `mapearIssuesZod` em `zod-validacao.pipe.ts` eliminando duplicação entre pipe e serviços de conclusão.

## Arquivos principais
- `packages/shared/src/lixeira-busca.ts` (`ConcluirCadastroSchema`, `pendente` em `ItemBuscaGlobalDto`)
- `apps/api/src/nucleo/busca/busca.service.ts` (`buscarPorCodigo`)
- `apps/api/src/shared-kernel/zod-validacao.pipe.ts` (`mapearIssuesZod`)
- `apps/api/src/cadastros/pessoas/` (`pessoas.repository.ts`, `pessoas.service.ts`, `pessoas.controller.ts`, `pessoa-lixeira-busca.provider.ts`)
- `apps/api/src/cadastros/imoveis/` (`imoveis.repository.ts`, `imoveis.service.ts`, `imoveis.controller.ts`, `imovel-edificio-lixeira-busca.provider.ts`)
- `apps/api/src/placas/placa-lixeira-busca.provider.ts`
- `apps/api/src/cadastros/pendentes-codigos/` (`cadastros-consulta.service.ts`, `cadastros-consulta.controller.ts`)
- `apps/api/src/cadastros/` (`cadastros.manifesto.ts`, `cadastros.module.ts`)
- `apps/api/test/integracao/0015_pendentes_codigos.test.ts`

## Testes
- Integração `0015_pendentes_codigos.test.ts`: selo `pendente` na busca global, exclusão de pendentes em rodízio/indicadores, recusa 400 ao concluir sem CPF/contato, conclusão após preenchimento, saída da fila e busca exata por código (pessoa com CPF mascarado, edifício, imóvel atual e histórico anterior, placa, contrato e lead).
- Comandos rodados: `pnpm qualidade` → **66 testes passando**, zero violações.

## Decisões tomadas nesta etapa
- `BuscaService.buscarPorCodigo` usa o mesmo mecanismo de provedores com checagem de módulo e permissão já consolidado na busca global, garantindo que futuros módulos (`contratos` e `comercial/leads`) funcionem automaticamente com uma única implementação de provedor.

## Pendências e riscos
- Nenhuma pendência bloqueante. Os provedores reais de banco de `contrato` e `lead` entram nas fases 3 e 6 respectivamente.

## Fora de escopo (não feito de propósito)
- Exportações Excel/PDF/CSV (etapa 2.8).
