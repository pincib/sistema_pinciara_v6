import {
  CANAIS_INTERACAO_LEAD,
  type CanalInteracaoLead,
  DIRECOES_INTERACAO_LEAD,
  type DirecaoInteracaoLead,
  dataHojeSaoPaulo,
  formatarReais,
  TIPOS_FOLLOWUP_LEAD,
  type TipoFollowUpLead,
} from "@pinciara/shared";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { useParams } from "react-router";
import { ErroApiCliente, type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";
import { listarPessoasApi, type PessoaDto } from "../cadastros/cadastrosApi.js";
import { formatarDataHoraPtBr, formatarDataPtBr } from "../design/formatadores.js";
import {
  Botao,
  CampoForm,
  Drawer,
  EstadoTela,
  FaixaPendencia,
  SeloStatus,
  useToast,
} from "../design/index.js";
import { NotasVinculadasSecao } from "../produtividade/NotasVinculadasSecao.js";
import {
  alterarStatusFollowUpApi,
  buscarLeadApi,
  criarFollowUpLeadApi,
  formatarPrazoSla,
  gerarWhatsappLeadApi,
  type LeadDto,
  podeEditarLead,
  reatribuirLeadApi,
  registrarInteracaoLeadApi,
  registrarWhatsappLeadApi,
} from "./comercialApi.js";

export function LeadFichaPage({ sessao }: { sessao: RespostaSessao }) {
  const { id } = useParams<{ id: string }>();
  const { notificar } = useToast();
  const podeGerenciar = temPermissaoSessao(sessao, "comercial", "gerenciar");

  const [lead, setLead] = useState<LeadDto | null>(null);
  const [corretores, setCorretores] = useState<PessoaDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [aba, setAba] = useState<"timeline" | "interacoes" | "followups">("timeline");

  const [canal, setCanal] = useState<CanalInteracaoLead>("telefone");
  const [direcao, setDirecao] = useState<DirecaoInteracaoLead>("realizada");
  const [resultadoInt, setResultadoInt] = useState("");

  const [fuTipo, setFuTipo] = useState<TipoFollowUpLead>("whatsapp");
  const [fuData, setFuData] = useState(dataHojeSaoPaulo());
  const [fuObs, setFuObs] = useState("");

  const [perguntarWhatsapp, setPerguntarWhatsapp] = useState(false);
  const [sugestaoFollowUp, setSugestaoFollowUp] = useState<{
    tipo: TipoFollowUpLead;
    data_agendada: string;
    observacao: string;
  } | null>(null);

  const [drawerReatribuir, setDrawerReatribuir] = useState(false);
  const [novoCorretorId, setNovoCorretorId] = useState("");
  const [motivoReatribuir, setMotivoReatribuir] = useState("");

  const carregar = useCallback(async () => {
    if (!id) {
      return;
    }
    const idNum = Number.parseInt(id, 10);
    setCarregando(true);
    setErro(null);
    try {
      const [l, cors] = await Promise.all([
        buscarLeadApi(idNum),
        listarPessoasApi({ papel: "corretor", limite: 100 }).catch(() => ({
          dados: [] as PessoaDto[],
        })),
      ]);
      setLead(l);
      setCorretores(cors.dados);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar lead.");
    } finally {
      setCarregando(false);
    }
  }, [id]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const editavel = lead ? podeEditarLead(sessao, lead.corretor_id, corretores) : false;

  async function abrirWhatsapp() {
    if (!lead) {
      return;
    }
    try {
      const res = await gerarWhatsappLeadApi(lead.id);
      window.open(res.url, "_blank", "noopener,noreferrer");
      setPerguntarWhatsapp(true);
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao gerar link.");
    }
  }

  async function registrarContatoWhatsapp() {
    if (!lead) {
      return;
    }
    try {
      const res = await registrarWhatsappLeadApi(lead.id);
      setPerguntarWhatsapp(false);
      setSugestaoFollowUp(res.sugestao_followup);
      notificar("sucesso", "Contato registrado na linha do tempo.");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao registrar contato.",
      );
    }
  }

  async function registrarInteracao(e: FormEvent) {
    e.preventDefault();
    if (!lead || !resultadoInt.trim()) {
      return;
    }
    try {
      await registrarInteracaoLeadApi(lead.id, {
        canal,
        direcao,
        resultado: resultadoInt.trim(),
      });
      setResultadoInt("");
      notificar("sucesso", "Interação registrada.");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao registrar interação.",
      );
    }
  }

  async function criarFollowUp(e: FormEvent) {
    e.preventDefault();
    if (!lead) {
      return;
    }
    try {
      await criarFollowUpLeadApi(lead.id, {
        tipo: fuTipo,
        data_agendada: fuData,
        ...(fuObs.trim() ? { observacao: fuObs.trim() } : {}),
      });
      setFuObs("");
      notificar("sucesso", "Follow-up agendado.");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao agendar follow-up.",
      );
    }
  }

  async function criarFollowUpSugerido() {
    if (!lead || !sugestaoFollowUp) {
      return;
    }
    try {
      await criarFollowUpLeadApi(lead.id, sugestaoFollowUp);
      setSugestaoFollowUp(null);
      notificar("sucesso", "Follow-up sugerido criado.");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao criar follow-up.",
      );
    }
  }

  async function confirmarReatribuicao(e: FormEvent) {
    e.preventDefault();
    if (!lead || !novoCorretorId || motivoReatribuir.trim().length < 3) {
      return;
    }
    try {
      await reatribuirLeadApi(lead.id, {
        corretorId: Number.parseInt(novoCorretorId, 10),
        motivo: motivoReatribuir.trim(),
        versao: lead.versao,
      });
      notificar("sucesso", "Lead reatribuído.");
      setDrawerReatribuir(false);
      setMotivoReatribuir("");
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao reatribuir.");
    }
  }

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Carregando ficha do lead..." />;
  }
  if (erro || !lead) {
    return (
      <EstadoTela
        estado="erro"
        mensagem={erro ?? "Lead não encontrado"}
        onTentarNovamente={() => void carregar()}
      />
    );
  }

  return (
    <div className="pagina-stack">
      <header className="lista-cabecalho">
        <div>
          <h1 className="titulo-pagina">
            {lead.codigo} · {lead.nome}
          </h1>
          <p className="texto-apoio">
            Etapa: <strong>{lead.etapa}</strong> · Corretor:{" "}
            <strong>{lead.corretor_nome ?? "Sem corretor"}</strong> · SLA:{" "}
            <strong>{formatarPrazoSla(lead.status_sla, lead.data_limite_sla)}</strong>
          </p>
        </div>
        <div className="lista-acoes">
          {lead.telefone ? (
            <Botao onClick={() => void abrirWhatsapp()}>Abrir WhatsApp</Botao>
          ) : null}
          {podeGerenciar ? (
            <Botao variante="secundario" onClick={() => setDrawerReatribuir(true)}>
              Reatribuir corretor
            </Botao>
          ) : null}
        </div>
      </header>

      {!editavel ? (
        <FaixaPendencia mensagem="Visualização somente leitura: este lead pertence a outro corretor." />
      ) : null}

      {perguntarWhatsapp ? (
        <FaixaPendencia
          mensagem="O contato pelo WhatsApp foi realizado? Registre na linha do tempo."
          acao={
            <div style={{ display: "flex", gap: 8 }}>
              <Botao tamanho="sm" onClick={() => void registrarContatoWhatsapp()}>
                Registrar contato
              </Botao>
              <Botao variante="secundario" tamanho="sm" onClick={() => setPerguntarWhatsapp(false)}>
                Agora não
              </Botao>
            </div>
          }
        />
      ) : null}

      {sugestaoFollowUp ? (
        <FaixaPendencia
          mensagem={`Follow-up sugerido para ${formatarDataPtBr(sugestaoFollowUp.data_agendada)}: ${sugestaoFollowUp.observacao}`}
          acao={
            <Botao tamanho="sm" onClick={() => void criarFollowUpSugerido()}>
              Agendar follow-up sugerido
            </Botao>
          }
        />
      ) : null}

      <div className="cartao" style={{ display: "grid", gap: 8, fontSize: 13 }}>
        <div>
          <strong>Telefone:</strong> {lead.telefone ?? "-"} | <strong>E-mail:</strong>{" "}
          {lead.email ?? "-"} | <strong>Orçamento:</strong>{" "}
          {lead.orcamento_centavos ? formatarReais(BigInt(lead.orcamento_centavos)) : "-"}
        </div>
        <div>
          <strong>Preferências:</strong> {lead.preferencias ?? "-"}
        </div>
        <div>
          <strong>Imóveis de interesse:</strong>{" "}
          {lead.imoveis.length === 0
            ? "Nenhum"
            : lead.imoveis.map((i) => `${i.imovel_codigo} (${i.interesse})`).join(", ")}
        </div>
      </div>

      <div className="tabs" role="tablist" aria-label="Abas da ficha do lead">
        <button
          type="button"
          role="tab"
          aria-selected={aba === "timeline"}
          className={aba === "timeline" ? "tab-btn tab-btn-ativa" : "tab-btn"}
          onClick={() => setAba("timeline")}
        >
          Linha do tempo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={aba === "interacoes"}
          className={aba === "interacoes" ? "tab-btn tab-btn-ativa" : "tab-btn"}
          onClick={() => setAba("interacoes")}
        >
          Interações ({lead.interacoes.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={aba === "followups"}
          className={aba === "followups" ? "tab-btn tab-btn-ativa" : "tab-btn"}
          onClick={() => setAba("followups")}
        >
          Follow-ups ({lead.follow_ups.length})
        </button>
      </div>

      {aba === "timeline" ? (
        <div className="cartao" style={{ display: "grid", gap: 8, fontSize: 13 }}>
          {lead.historico_etapas.length === 0 && lead.reatribuicoes.length === 0 ? (
            <p style={{ margin: 0, color: "var(--muted)" }}>
              Nenhuma mudança de etapa ou reatribuição registrada até o momento.
            </p>
          ) : (
            <ul style={{ margin: 0, paddingInlineStart: 18 }}>
              {lead.historico_etapas.map((h) => (
                <li key={`et-${h.id}`}>
                  {formatarDataHoraPtBr(h.criado_em)} · Etapa: {h.de_etapa} para {h.para_etapa}
                  {h.motivo ? ` (${h.motivo})` : ""}
                </li>
              ))}
              {lead.reatribuicoes.map((r) => (
                <li key={`re-${r.id}`}>
                  {formatarDataHoraPtBr(r.criado_em)} · Reatribuição ({r.origem}): {r.motivo}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : aba === "interacoes" ? (
        <div style={{ display: "grid", gap: 12 }}>
          {editavel ? (
            <form
              onSubmit={(e) => void registrarInteracao(e)}
              className="cartao"
              style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}
            >
              <CampoForm
                rotulo="Canal"
                renderControle={({ id: cid }) => (
                  <select
                    id={cid}
                    value={canal}
                    onChange={(e) => setCanal(e.target.value as CanalInteracaoLead)}
                  >
                    {CANAIS_INTERACAO_LEAD.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                )}
              />
              <CampoForm
                rotulo="Direção"
                renderControle={({ id: did }) => (
                  <select
                    id={did}
                    value={direcao}
                    onChange={(e) => setDirecao(e.target.value as DirecaoInteracaoLead)}
                  >
                    {DIRECOES_INTERACAO_LEAD.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                )}
              />
              <CampoForm
                rotulo="Resultado"
                obrigatorio
                renderControle={({ id: rid, required }) => (
                  <input
                    id={rid}
                    type="text"
                    value={resultadoInt}
                    onChange={(e) => setResultadoInt(e.target.value)}
                    required={required}
                  />
                )}
              />
              <Botao type="submit" tamanho="sm">
                Registrar interação
              </Botao>
            </form>
          ) : null}

          <div className="cartao" style={{ fontSize: 13 }}>
            {lead.interacoes.length === 0 ? (
              <p style={{ margin: 0, color: "var(--muted)" }}>Nenhuma interação registrada.</p>
            ) : (
              <ul style={{ margin: 0, paddingInlineStart: 18 }}>
                {lead.interacoes.map((it) => (
                  <li key={it.id}>
                    {formatarDataHoraPtBr(it.realizada_em)} · [{it.canal}/{it.direcao}]{" "}
                    {it.resultado}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          {editavel ? (
            <form
              onSubmit={(e) => void criarFollowUp(e)}
              className="cartao"
              style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}
            >
              <CampoForm
                rotulo="Tipo"
                renderControle={({ id: tid }) => (
                  <select
                    id={tid}
                    value={fuTipo}
                    onChange={(e) => setFuTipo(e.target.value as TipoFollowUpLead)}
                  >
                    {TIPOS_FOLLOWUP_LEAD.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                )}
              />
              <CampoForm
                rotulo="Data agendada"
                obrigatorio
                renderControle={({ id: dtId, required }) => (
                  <input
                    id={dtId}
                    type="date"
                    value={fuData}
                    onChange={(e) => setFuData(e.target.value)}
                    required={required}
                  />
                )}
              />
              <CampoForm
                rotulo="Observação"
                renderControle={({ id: obId }) => (
                  <input
                    id={obId}
                    type="text"
                    value={fuObs}
                    onChange={(e) => setFuObs(e.target.value)}
                  />
                )}
              />
              <Botao type="submit" tamanho="sm">
                Agendar follow-up
              </Botao>
            </form>
          ) : null}

          <div className="cartao" style={{ display: "grid", gap: 8, fontSize: 13 }}>
            {lead.follow_ups.length === 0 ? (
              <p style={{ margin: 0, color: "var(--muted)" }}>Nenhum follow-up agendado.</p>
            ) : (
              lead.follow_ups.map((f) => (
                <div
                  key={f.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <span>
                    {formatarDataPtBr(f.data_agendada)} ({f.tipo}): {f.observacao ?? "-"}
                  </span>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <SeloStatus
                      tom={
                        f.status === "concluido"
                          ? "ok"
                          : f.status === "cancelado"
                            ? "neutro"
                            : "aviso"
                      }
                      texto={f.status}
                    />
                    {editavel && f.status === "pendente" ? (
                      <Botao
                        tamanho="sm"
                        variante="secundario"
                        onClick={() =>
                          void alterarStatusFollowUpApi(f.id, "concluir")
                            .then(carregar)
                            .catch(() => notificar("erro", "Erro ao concluir follow-up."))
                        }
                      >
                        Concluir
                      </Botao>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <Drawer
        aberto={drawerReatribuir}
        titulo="Reatribuir lead"
        onFechar={() => setDrawerReatribuir(false)}
      >
        <form onSubmit={(e) => void confirmarReatribuicao(e)} style={{ display: "grid", gap: 12 }}>
          <CampoForm
            rotulo="Novo corretor"
            obrigatorio
            renderControle={({ id: cid, required }) => (
              <select
                id={cid}
                value={novoCorretorId}
                onChange={(e) => setNovoCorretorId(e.target.value)}
                required={required}
              >
                <option value="">Selecione...</option>
                {corretores.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Motivo da reatribuição"
            obrigatorio
            renderControle={({ id: mid, required }) => (
              <input
                id={mid}
                type="text"
                value={motivoReatribuir}
                onChange={(e) => setMotivoReatribuir(e.target.value)}
                required={required}
              />
            )}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setDrawerReatribuir(false)}>
              Cancelar
            </Botao>
            <Botao type="submit">Confirmar reatribuição</Botao>
          </div>
        </form>
      </Drawer>
      <NotasVinculadasSecao vinculo={{ lead_id: lead.id }} podeEscrever={editavel} />
    </div>
  );
}
