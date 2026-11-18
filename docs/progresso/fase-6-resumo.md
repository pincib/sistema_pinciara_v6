# Marco M6 — Resumo da Fase 6 (Comercial)

## Objetivo atingido
Módulo `ComercialModule` completo, integrado aos módulos `NucleoModule` (`ModulosRegistry`, `AuditoriaService`, `LixeiraService`, `BuscaService`, `ExportacoesService`, `CamposPersonalizadosService`, `PermissoesService`) e `CadastrosModule` (`PessoasService`), respeitando todas as regras de funil, rodízio, SLA, comunicação via `wa.me` sem envio automático e controle de propriedade anti-IDOR.

## Etapas concluídas
- **6.1 (`0032_leads`):** `leads` (`LE...`), `lead_imoveis`, `pessoa_corretor.usuario_id`, trigger `DEFERRABLE` obrigando portal, corretor e ≥ 1 imóvel no `COMMIT` para `tipo_registro = 'lead'`, contatos parciais fora das métricas, busca/lixeira/exportação.
- **6.2 (`0033_lead_historico_etapas`):** matriz pura de transições em `comercial/funil.ts`, endpoints `/etapa`, `/perder` (motivo + detalhe ≥ 3), `/reativar` (`novo | contato | visita`) e histórico imutável append-only.
- **6.3 (`0034_lead_interacoes_followups_reatribuicoes`):** interações append-only atualizando `data_primeiro_contato` e `status_sla`, follow-ups idempotentes por `(lead_id, data_agendada, tipo)`, concluir/cancelar em `/follow-ups/:id/*` e reatribuição manual restrita a `comercial.gerenciar`.
- **6.4:** fila determinística de rodízio por menor carga em aberto (desempate menor `id`, ignorando inativos/pendentes) e processamento de SLA de 1 hora (`HORAS_PRIMEIRO_CONTATO = 1`) via `/comercial/sla/processar` e abertura de `GET /comercial/rodizio`.
- **6.5 (`0035_lead_inquilino`):** fila `GET /comercial/contatos-invalidos` (4 regras), correção sem alterar etapa/corretor/SLA, promoção `contato -> lead`, e geração transacional idempotente de pessoa `inquilino` pendente ao mover lead para `ganho`.
- **6.6 (`0036_modelos_mensagem`):** modelos versionados `followup_lead` e `atualizacao_bimestral` com `texto_original` restaurável, link `https://wa.me/55...` com codificação UTF-8 e registro manual com sugestão de follow-up.
- **6.7:** `LeadPolicy` permitindo leitura global de leads (`comercial.ler`) e bloqueando mutações cruzadas entre corretores (`403 SEM_PERMISSAO`).

## Verificação consolidada do Marco M6
- Migrações aplicadas sequencialmente: `0032` a `0036`.
- `pnpm qualidade` (execução final): Biome (330 arquivos), TypeScript, 105 testes (`28` em `shared`, `67` em `api`, `3` em `web`, `7` em `tools`) e `check-no-float` 100% aprovados.
