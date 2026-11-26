import {
  ETAPAS_FUNIL,
  type EtapaFunil,
  type EtapaReativacaoFunil,
  MOTIVOS_PERDA_LEAD,
  type MotivoPerdaLead,
} from "@pinciara/shared";
import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import {
  ErroApiCliente,
  type RespostaSessao,
  requisitarApi,
  temPermissaoSessao,
} from "../api/cliente.js";
import {
  type ImovelDto,
  listarImoveisApi,
  listarPessoasApi,
  type PessoaDto,
} from "../cadastros/cadastrosApi.js";
import {
  Botao,
  CampoForm,
  type CardKanbanDnd,
  type ColunaKanbanDnd,
  Drawer,
  EstadoTela,
  KanbanDnd,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../design/index.js";
import {
  alterarEtapaLeadApi,
  atualizarModeloFollowUpApi,
  type ContatoInvalidoDto,
  corrigirLeadApi,
  criarLeadApi,
  type EstadoRodizioDto,
  formatarPrazoSla,
  type LeadDto,
  listarContatosInvalidosApi,
  listarLeadsApi,
  type ModeloMensagemDto,
  obterModeloFollowUpApi,
  obterRodizioApi,
  perderLeadApi,
  podeEditarLead,
  processarSlaApi,
  reativarLeadApi,
} from "./comercialApi.js";
import { FollowUpsTab } from "./FollowUpsTab.js";

const ROTULO_ETAPA: Record<EtapaFunil, string> = {
  novo: "Novo",
  contato: "Contato",
  visita: "Visita",
  proposta: "Proposta",
  negociacao: "Negociação",
  ganho: "Ganho",
  perdido: "Perdido",
};

interface CardLeadKanban extends CardKanbanDnd {
  lead: LeadDto;
}

export function ComercialPage({ sessao }: { sessao: RespostaSessao }) {
  const { notificar } = useToast();
  const podeEscrever = temPermissaoSessao(sessao, "comercial", "escrever");
  const podeGerenciar = temPermissaoSessao(sessao, "comercial", "gerenciar");

  const [aba, setAba] = useState<"funil" | "followup" | "invalidos" | "rodizio" | "modelo">(
    "funil",
  );
  const [leads, setLeads] = useState<LeadDto[]>([]);
  const [corretores, setCorretores] = useState<PessoaDto[]>([]);
  const [imoveis, setImoveis] = useState<ImovelDto[]>([]);
  const [portais, setPortais] = useState<Array<{ id: number; nome: string }>>([]);
  const [invalidos, setInvalidos] = useState<ContatoInvalidoDto[]>([]);
  const [rodizio, setRodizio] = useState<EstadoRodizioDto | null>(null);
  const [modelo, setModelo] = useState<ModeloMensagemDto | null>(null);
  const [textoModelo, setTextoModelo] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [perderAlvo, setPerderAlvo] = useState<LeadDto | null>(null);
  const [motivoPerda, setMotivoPerda] = useState<MotivoPerdaLead>("preco");
  const [detalhePerda, setDetalhePerda] = useState("");

  const [drawerNovo, setDrawerNovo] = useState(false);
  const [novoNome, setNovoNome] = useState("");
  const [novoTel, setNovoTel] = useState("");
  const [novoPortal, setNovoPortal] = useState("");
  const [novoImovelId, setNovoImovelId] = useState("");
  const [novoCorretorId, setNovoCorretorId] = useState("");

  const [corrigirAlvo, setCorrigirAlvo] = useState<ContatoInvalidoDto | null>(null);
  const [corrNome, setCorrNome] = useState("");
  const [corrTel, setCorrTel] = useState("");
  const [corrPortal, setCorrPortal] = useState("");
  const [corrImovelId, setCorrImovelId] = useState("");

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [leadsRes, corRes, invRes, rodRes, modRes, imvRes, portRes] = await Promise.all([
        listarLeadsApi(),
        listarPessoasApi({ papel: "corretor", limite: 100 }).catch(() => ({
          dados: [] as PessoaDto[],
        })),
        listarContatosInvalidosApi().catch(() => ({ dados: [] as ContatoInvalidoDto[], total: 0 })),
        obterRodizioApi().catch(() => null),
        obterModeloFollowUpApi().catch(() => null),
        listarImoveisApi({ limite: 100 }).catch(() => ({ dados: [] as ImovelDto[] })),
        requisitarApi<{ dados: Array<{ id: number; nome: string; ativo: boolean }> }>(
          "/listas/portais_origem",
        ).catch(() => ({ dados: [] as Array<{ id: number; nome: string; ativo: boolean }> })),
      ]);
      setLeads(leadsRes.dados);
      setCorretores(corRes.dados);
      setInvalidos(invRes.dados);
      setRodizio(rodRes);
      setModelo(modRes);
      if (modRes) {
        setTextoModelo(modRes.texto);
      }
      setImoveis(imvRes.dados);
      setPortais(portRes.dados.filter((p) => p.ativo));
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar Comercial.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const destinosFunil = useMemo(
    () => ETAPAS_FUNIL.map((e) => ({ chave: e, titulo: ROTULO_ETAPA[e] })),
    [],
  );

  const colunasKanban: ColunaKanbanDnd<CardLeadKanban>[] = useMemo(() => {
    return ETAPAS_FUNIL.map((etapa) => ({
      chave: etapa,
      titulo: ROTULO_ETAPA[etapa],
      cards: leads
        .filter((l) => l.tipo_registro === "lead" && l.etapa === etapa)
        .map((lead) => ({
          id: lead.id,
          titulo: `${lead.codigo} · ${lead.nome}`,
          ...(lead.imoveis[0]?.imovel_codigo
            ? { subtitulo: `Imóvel: ${lead.imoveis[0].imovel_codigo}` }
            : {}),
          responsavel: lead.corretor_nome ?? "Sem corretor",
          prazo: formatarPrazoSla(lead.status_sla, lead.data_limite_sla),
          rotulo: {
            texto: lead.status_sla,
            tom:
              lead.status_sla === "cumprido"
                ? ("ok" as const)
                : lead.status_sla === "estourado"
                  ? ("erro" as const)
                  : ("aviso" as const),
          },
          somenteLeitura: !podeEditarLead(sessao, lead.corretor_id, corretores),
          lead,
        })),
    }));
  }, [leads, sessao, corretores]);

  async function moverLead(cardId: string | number, para: string) {
    const id = typeof cardId === "number" ? cardId : Number.parseInt(cardId, 10);
    const lead = leads.find((l) => l.id === id);
    if (!lead || para === lead.etapa) {
      return;
    }

    if (para === "perdido") {
      setPerderAlvo(lead);
      setMotivoPerda("preco");
      setDetalhePerda("");
      return;
    }

    try {
      if (
        lead.etapa === "perdido" &&
        (para === "novo" || para === "contato" || para === "visita")
      ) {
        await reativarLeadApi(lead.id, { versao: lead.versao, para: para as EtapaReativacaoFunil });
      } else {
        await alterarEtapaLeadApi(lead.id, para as EtapaFunil, lead.versao);
      }
      notificar("sucesso", `Lead ${lead.codigo} movido para ${ROTULO_ETAPA[para as EtapaFunil]}.`);
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Transição não permitida no funil.",
      );
      await carregar();
    }
  }

  async function confirmarPerda(e: FormEvent) {
    e.preventDefault();
    if (!perderAlvo || detalhePerda.trim().length < 3) {
      notificar("erro", "Informe o motivo e detalhe com pelo menos 3 caracteres.");
      return;
    }
    try {
      await perderLeadApi(perderAlvo.id, {
        versao: perderAlvo.versao,
        motivo: motivoPerda,
        detalhe: detalhePerda.trim(),
      });
      notificar("sucesso", `Lead ${perderAlvo.codigo} movido para Perdido.`);
      setPerderAlvo(null);
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao registrar perda.",
      );
    }
  }

  async function criarNovoLead(e: FormEvent) {
    e.preventDefault();
    if (novoNome.trim().length < 1) {
      notificar("erro", "Informe o nome do lead.");
      return;
    }
    const imovelIdNum = novoImovelId ? Number.parseInt(novoImovelId, 10) : null;
    const portalIdNum = novoPortal ? Number.parseInt(novoPortal, 10) : null;
    const corretorIdNum = novoCorretorId ? Number.parseInt(novoCorretorId, 10) : null;
    try {
      await criarLeadApi({
        nome: novoNome.trim(),
        telefone: novoTel.trim() || null,
        portal_origem_id: portalIdNum,
        ...(corretorIdNum ? { corretor_id: corretorIdNum } : {}),
        imoveis: imovelIdNum ? [{ imovel_id: imovelIdNum, prioridade: 1, interesse: "alto" }] : [],
      });
      notificar("sucesso", "Lead cadastrado.");
      setDrawerNovo(false);
      setNovoNome("");
      setNovoTel("");
      setNovoCorretorId("");
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao criar lead.");
    }
  }

  async function salvarCorrecao(e: FormEvent) {
    e.preventDefault();
    if (!corrigirAlvo) {
      return;
    }
    const imovelIdNum = corrImovelId ? Number.parseInt(corrImovelId, 10) : null;
    const portalIdNum = corrPortal ? Number.parseInt(corrPortal, 10) : null;
    try {
      await corrigirLeadApi(corrigirAlvo.id, {
        versao: corrigirAlvo.versao,
        nome: corrNome.trim(),
        telefone: corrTel.trim() || null,
        portal_origem_id: portalIdNum,
        ...(imovelIdNum
          ? { imoveis: [{ imovel_id: imovelIdNum, prioridade: 1, interesse: "alto" }] }
          : {}),
      });
      notificar("sucesso", `Cadastro ${corrigirAlvo.codigo} corrigido.`);
      setCorrigirAlvo(null);
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao corrigir contato.",
      );
    }
  }

  async function salvarModelo(restaurar = false) {
    try {
      const atual = await atualizarModeloFollowUpApi(
        restaurar ? { restaurar_original: true } : { texto: textoModelo },
      );
      setModelo(atual);
      setTextoModelo(atual.texto);
      notificar(
        "sucesso",
        restaurar ? "Modelo restaurado ao texto original." : `Modelo salvo (v${atual.versao}).`,
      );
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao salvar modelo.");
    }
  }

  async function executarSla() {
    try {
      const res = await processarSlaApi();
      notificar(
        "sucesso",
        `SLA processado: ${res.reatribuidos} reatribuído(s), ${res.sem_alternativa} sem alternativa.`,
      );
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao processar SLA.");
    }
  }

  return (
    <div className="pagina-stack">
      <header className="lista-cabecalho">
        <div>
          <h1 className="titulo-pagina">Comercial</h1>
        </div>
        {podeEscrever ? (
          <Botao variante="primario" onClick={() => setDrawerNovo(true)}>
            Novo lead
          </Botao>
        ) : null}
      </header>

      <div className="tabs" role="tablist" aria-label="Seções do Comercial">
        <button
          type="button"
          role="tab"
          aria-selected={aba === "funil"}
          className={aba === "funil" ? "tab-btn tab-btn-ativa" : "tab-btn"}
          onClick={() => setAba("funil")}
        >
          Funil (Kanban)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={aba === "followup"}
          className={aba === "followup" ? "tab-btn tab-btn-ativa" : "tab-btn"}
          onClick={() => setAba("followup")}
        >
          Follow-up
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={aba === "invalidos"}
          className={aba === "invalidos" ? "tab-btn tab-btn-ativa" : "tab-btn"}
          onClick={() => setAba("invalidos")}
        >
          Contatos inválidos ({invalidos.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={aba === "rodizio"}
          className={aba === "rodizio" ? "tab-btn tab-btn-ativa" : "tab-btn"}
          onClick={() => setAba("rodizio")}
        >
          Rodízio e SLA
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={aba === "modelo"}
          className={aba === "modelo" ? "tab-btn tab-btn-ativa" : "tab-btn"}
          onClick={() => setAba("modelo")}
        >
          Modelo WhatsApp
        </button>
      </div>

      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando Comercial..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : aba === "followup" ? (
        <FollowUpsTab leads={leads} podeEscrever={podeEscrever} aoAlterar={carregar} />
      ) : aba === "funil" ? (
        <KanbanDnd
          ariaLabel="Funil de leads"
          colunas={colunasKanban}
          destinosPermitidos={destinosFunil}
          onMover={(id, para) => void moverLead(id, para)}
          obterAcoesCard={(card) => (
            <Link to={`/comercial/leads/${card.id}`} className="btn btn-secundario btn-sm">
              Ficha do lead
            </Link>
          )}
        />
      ) : aba === "invalidos" ? (
        invalidos.length === 0 ? (
          <EstadoTela
            estado="vazio"
            titulo="Nenhum contato inválido"
            descricao="Todos os contatos atendem aos requisitos mínimos."
          />
        ) : (
          <TabelaDados
            legenda="Contatos com cadastro incompleto"
            linhas={invalidos}
            obterId={(i) => i.id}
            colunas={[
              { chave: "cod", titulo: "Código", renderizar: (i) => i.codigo },
              { chave: "nome", titulo: "Nome", renderizar: (i) => i.nome },
              {
                chave: "motivos",
                titulo: "Motivos",
                renderizar: (i) => i.motivos_invalidos.join(", "),
              },
              {
                chave: "acoes",
                titulo: "Ações",
                renderizar: (i) =>
                  podeEscrever ? (
                    <Botao
                      tamanho="sm"
                      onClick={() => {
                        setCorrigirAlvo(i);
                        setCorrNome(i.nome);
                        setCorrTel(i.telefone ?? "");
                        setCorrPortal(i.portal_origem_id ? String(i.portal_origem_id) : "");
                        setCorrImovelId("");
                      }}
                    >
                      Corrigir
                    </Botao>
                  ) : (
                    "-"
                  ),
              },
            ]}
          />
        )
      ) : aba === "rodizio" && rodizio ? (
        <div style={{ display: "grid", gap: 16 }}>
          <div
            className="cartao"
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <div style={{ fontSize: 13 }}>
              <strong>Regra de SLA vigente:</strong> {rodizio.regra.horas_primeiro_contato} hora
              para o primeiro contato (rodízio por menor carga em aberto).
            </div>
            {podeGerenciar ? (
              <Botao variante="secundario" tamanho="sm" onClick={() => void executarSla()}>
                Processar SLA vencido
              </Botao>
            ) : null}
          </div>

          <TabelaDados
            legenda="Fila de corretores no rodízio"
            linhas={rodizio.fila}
            obterId={(c) => c.corretor_id}
            colunas={[
              { chave: "nome", titulo: "Corretor", renderizar: (c) => c.nome },
              {
                chave: "carga",
                titulo: "Leads em aberto",
                numerica: true,
                renderizar: (c) => c.carga_aberta,
              },
            ]}
          />

          <TabelaDados
            legenda="Leads aguardando primeiro contato (SLA)"
            linhas={rodizio.aguardando_primeiro_contato}
            obterId={(l) => l.lead_id}
            colunas={[
              { chave: "cod", titulo: "Lead", renderizar: (l) => `${l.codigo} · ${l.nome}` },
              {
                chave: "sla",
                titulo: "Prazo restante",
                renderizar: (l) => (
                  <SeloStatus
                    tom={l.status_sla === "estourado" ? "erro" : "aviso"}
                    texto={formatarPrazoSla(l.status_sla, l.data_limite_sla)}
                  />
                ),
              },
            ]}
          />
        </div>
      ) : (
        <div className="cartao" style={{ display: "grid", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 15 }}>
            Modelo de mensagem WhatsApp (versão {modelo?.versao ?? 1})
          </h2>
          <CampoForm
            rotulo="Texto do modelo (suporta {{nome}}, {{imovel}}, {{codigo}})"
            renderControle={({ id }) => (
              <textarea
                id={id}
                rows={4}
                value={textoModelo}
                onChange={(e) => setTextoModelo(e.target.value)}
                readOnly={!podeEscrever}
              />
            )}
          />
          {podeEscrever ? (
            <div style={{ display: "flex", gap: 8 }}>
              <Botao onClick={() => void salvarModelo(false)}>Salvar modelo</Botao>
              <Botao variante="secundario" onClick={() => void salvarModelo(true)}>
                Restaurar texto original
              </Botao>
            </div>
          ) : null}
        </div>
      )}

      <Drawer
        aberto={perderAlvo !== null}
        titulo={perderAlvo ? `Perder lead ${perderAlvo.codigo}` : "Perder lead"}
        onFechar={() => setPerderAlvo(null)}
      >
        <form onSubmit={(e) => void confirmarPerda(e)} style={{ display: "grid", gap: 12 }}>
          <CampoForm
            rotulo="Motivo da perda"
            obrigatorio
            renderControle={({ id }) => (
              <select
                id={id}
                value={motivoPerda}
                onChange={(e) => setMotivoPerda(e.target.value as MotivoPerdaLead)}
              >
                {MOTIVOS_PERDA_LEAD.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Detalhe da perda"
            obrigatorio
            ajuda="Mínimo 3 caracteres."
            renderControle={({ id, ariaDescribedBy, required }) => (
              <textarea
                id={id}
                aria-describedby={ariaDescribedBy}
                rows={3}
                value={detalhePerda}
                onChange={(e) => setDetalhePerda(e.target.value)}
                required={required}
              />
            )}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setPerderAlvo(null)}>
              Cancelar
            </Botao>
            <Botao type="submit" variante="perigo">
              Confirmar perda
            </Botao>
          </div>
        </form>
      </Drawer>

      <Drawer aberto={drawerNovo} titulo="Novo lead" onFechar={() => setDrawerNovo(false)}>
        {drawerNovo ? (
          <form onSubmit={(e) => void criarNovoLead(e)} style={{ display: "grid", gap: 12 }}>
            <CampoForm
              rotulo="Nome"
              obrigatorio
              renderControle={({ id, required }) => (
                <input
                  id={id}
                  type="text"
                  value={novoNome}
                  onChange={(e) => setNovoNome(e.target.value)}
                  required={required}
                />
              )}
            />
            <CampoForm
              rotulo="Telefone"
              renderControle={({ id }) => (
                <input
                  id={id}
                  type="text"
                  value={novoTel}
                  onChange={(e) => setNovoTel(e.target.value)}
                  placeholder="21999990000"
                />
              )}
            />
            <CampoForm
              rotulo="Portal de origem"
              obrigatorio
              renderControle={({ id, required }) => (
                <select
                  id={id}
                  required={required}
                  value={novoPortal}
                  onChange={(e) => setNovoPortal(e.target.value)}
                >
                  <option value="">Selecione</option>
                  {portais.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              )}
            />
            <CampoForm
              rotulo="Imóvel de interesse"
              obrigatorio
              renderControle={({ id, required }) => (
                <select
                  id={id}
                  required={required}
                  value={novoImovelId}
                  onChange={(e) => setNovoImovelId(e.target.value)}
                >
                  <option value="">Selecione</option>
                  {imoveis.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.codigo} · {i.logradouro}, {i.numero}
                    </option>
                  ))}
                </select>
              )}
            />
            <CampoForm
              rotulo="Corretor responsável"
              obrigatorio
              renderControle={({ id, required }) => (
                <select
                  id={id}
                  required={required}
                  value={novoCorretorId}
                  onChange={(e) => setNovoCorretorId(e.target.value)}
                >
                  <option value="">Selecione</option>
                  {corretores.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.codigo} · {c.nome}
                    </option>
                  ))}
                </select>
              )}
            />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <Botao type="button" variante="secundario" onClick={() => setDrawerNovo(false)}>
                Cancelar
              </Botao>
              <Botao type="submit">Salvar lead</Botao>
            </div>
          </form>
        ) : null}
      </Drawer>

      <Drawer
        aberto={corrigirAlvo !== null}
        titulo={corrigirAlvo ? `Corrigir ${corrigirAlvo.codigo}` : "Corrigir"}
        onFechar={() => setCorrigirAlvo(null)}
      >
        <form onSubmit={(e) => void salvarCorrecao(e)} style={{ display: "grid", gap: 12 }}>
          <CampoForm
            rotulo="Nome"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={corrNome}
                onChange={(e) => setCorrNome(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Telefone"
            renderControle={({ id }) => (
              <input
                id={id}
                type="text"
                value={corrTel}
                onChange={(e) => setCorrTel(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="Portal de origem"
            renderControle={({ id }) => (
              <select id={id} value={corrPortal} onChange={(e) => setCorrPortal(e.target.value)}>
                <option value="">Selecione...</option>
                {portais.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Imóvel de interesse"
            renderControle={({ id }) => (
              <select
                id={id}
                value={corrImovelId}
                onChange={(e) => setCorrImovelId(e.target.value)}
              >
                <option value="">Opcional</option>
                {imoveis.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.codigo} · {i.logradouro}, {i.numero}
                  </option>
                ))}
              </select>
            )}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setCorrigirAlvo(null)}>
              Cancelar
            </Botao>
            <Botao type="submit">Salvar correção</Botao>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
