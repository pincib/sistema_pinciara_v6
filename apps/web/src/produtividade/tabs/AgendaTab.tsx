import {
  dataHojeSaoPaulo,
  REGRAS_RECORRENCIA_AGENDA,
  type RegraRecorrenciaAgenda,
  VISIBILIDADES_AGENDA,
  type VisibilidadeAgenda,
} from "@pinciara/shared";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import { formatarDataHoraPtBr } from "../../design/formatadores.js";
import {
  Botao,
  CampoForm,
  ConfirmacaoDialog,
  Drawer,
  EstadoTela,
  SeloStatus,
  useToast,
} from "../../design/index.js";
import { ObservacoesPainel } from "../ObservacoesPainel.js";
import {
  type AgendaEventoDto,
  criarAgendaEventoApi,
  listarAgendaApi,
  removerAgendaEventoApi,
  revogarTokenIcsApi,
} from "../produtividadeApi.js";

const DIAS_SEMANA_CURTOS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;
const MESES_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
] as const;

const COR_VISIBILIDADE: Record<string, string> = {
  privado: "var(--s5)",
  equipe: "var(--s1)",
  publico: "var(--ok)",
};

function adicionarDiasIso(iso: string, delta: number): string {
  const dt = new Date(`${iso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

function inicioSemanaIso(iso: string): string {
  const dt = new Date(`${iso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() - dt.getUTCDay());
  return dt.toISOString().slice(0, 10);
}

function diasDoMes(ano: number, mesZero: number): Array<string | null> {
  const primeiro = new Date(Date.UTC(ano, mesZero, 1, 12));
  const ultimo = new Date(Date.UTC(ano, mesZero + 1, 0, 12));
  const celulas: Array<string | null> = Array.from({ length: primeiro.getUTCDay() }, () => null);
  for (let d = 1; d <= ultimo.getUTCDate(); d += 1) {
    celulas.push(
      `${String(ano)}-${String(mesZero + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    );
  }
  return celulas;
}

export function AgendaTab({
  podeEscrever,
  usuarioId,
}: {
  podeEscrever: boolean;
  usuarioId: number;
}) {
  const { notificar } = useToast();
  const hoje = dataHojeSaoPaulo();
  const [visao, setVisao] = useState<"semana" | "mes" | "dia">("semana");
  const [dataBase, setDataBase] = useState(hoje);
  const [eventos, setEventos] = useState<AgendaEventoDto[]>([]);
  const [feedIcsUrl, setFeedIcsUrl] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [filtroVisibilidade, setFiltroVisibilidade] = useState<Record<string, boolean>>({
    privado: true,
    equipe: true,
    publico: true,
  });

  const [drawerNovo, setDrawerNovo] = useState(false);
  const [eventoDetalhe, setEventoDetalhe] = useState<AgendaEventoDto | null>(null);
  const [eventoExcluir, setEventoExcluir] = useState<AgendaEventoDto | null>(null);
  const [titulo, setTitulo] = useState("");
  const [inicio, setInicio] = useState(`${hoje}T09:00`);
  const [fim, setFim] = useState(`${hoje}T10:00`);
  const [visibilidade, setVisibilidade] = useState<VisibilidadeAgenda>("privado");
  const [recorrencia, setRecorrencia] = useState<RegraRecorrenciaAgenda | "">("");

  const carregar = useCallback(async (signal?: AbortSignal) => {
    setCarregando(true);
    setErro(null);
    try {
      const res = await listarAgendaApi();
      if (signal?.aborted) {
        return;
      }
      setEventos(res.dados);
    } catch (causa) {
      if (signal?.aborted) {
        return;
      }
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar agenda.");
    } finally {
      if (!signal?.aborted) {
        setCarregando(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void carregar(controller.signal);
    return () => controller.abort();
  }, [carregar]);

  async function criarEvento(e: FormEvent) {
    e.preventDefault();
    if (!titulo.trim()) {
      return;
    }
    try {
      await criarAgendaEventoApi({
        titulo: titulo.trim(),
        inicio: new Date(inicio).toISOString(),
        fim: new Date(fim).toISOString(),
        visibilidade,
        regra_recorrencia: recorrencia || null,
      });
      notificar("sucesso", "Compromisso salvo na agenda.");
      setDrawerNovo(false);
      setTitulo("");
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao criar evento.");
    }
  }

  async function gerarTokenIcs() {
    try {
      const res = await revogarTokenIcsApi();
      setFeedIcsUrl(res.url_feed);
      notificar("sucesso", "Novo link de calendário gerado (o anterior foi revogado).");
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao gerar token.");
    }
  }

  const [anoBase, mesBase] = useMemo(() => {
    const [a, m] = dataBase.split("-").map((x) => Number.parseInt(x, 10));
    return [a || 2026, (m || 1) - 1] as const;
  }, [dataBase]);

  const diasMiniCalendario = useMemo(() => diasDoMes(anoBase, mesBase), [anoBase, mesBase]);
  const inicioSemana = useMemo(() => inicioSemanaIso(dataBase), [dataBase]);
  const diasSemana = useMemo(
    () => Array.from({ length: 7 }, (_, i) => adicionarDiasIso(inicioSemana, i)),
    [inicioSemana],
  );

  const filtrados = useMemo(
    () =>
      eventos.filter((ev) => {
        if (filtroVisibilidade[ev.visibilidade] === false) {
          return false;
        }
        const dt = ev.inicio.slice(0, 10);
        if (visao === "dia") {
          return dt === dataBase;
        }
        if (visao === "mes") {
          return dt.slice(0, 7) === dataBase.slice(0, 7);
        }
        const fimSemana = adicionarDiasIso(inicioSemana, 6);
        return dt >= inicioSemana && dt <= fimSemana;
      }),
    [eventos, filtroVisibilidade, visao, dataBase, inicioSemana],
  );

  function navegar(direcao: -1 | 1) {
    if (visao === "dia") {
      setDataBase(adicionarDiasIso(dataBase, direcao));
    } else if (visao === "semana") {
      setDataBase(adicionarDiasIso(dataBase, direcao * 7));
    } else {
      const dt = new Date(Date.UTC(anoBase, mesBase + direcao, 1, 12));
      setDataBase(dt.toISOString().slice(0, 10));
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div
        className="cartao"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
          <strong style={{ fontSize: 16, marginRight: 6 }}>
            {MESES_PT[mesBase]} {anoBase}
          </strong>
          <Botao variante="secundario" tamanho="sm" onClick={() => setDataBase(hoje)}>
            Hoje
          </Botao>
          <Botao
            variante="secundario"
            tamanho="sm"
            aria-label="Período anterior"
            onClick={() => navegar(-1)}
          >
            <ChevronLeft size={14} aria-hidden="true" />
          </Botao>
          <Botao
            variante="secundario"
            tamanho="sm"
            aria-label="Próximo período"
            onClick={() => navegar(1)}
          >
            <ChevronRight size={14} aria-hidden="true" />
          </Botao>
          <Botao
            variante={visao === "semana" ? "primario" : "secundario"}
            tamanho="sm"
            onClick={() => setVisao("semana")}
          >
            Semana
          </Botao>
          <Botao
            variante={visao === "mes" ? "primario" : "secundario"}
            tamanho="sm"
            onClick={() => setVisao("mes")}
          >
            Mês
          </Botao>
          <Botao
            variante={visao === "dia" ? "primario" : "secundario"}
            tamanho="sm"
            onClick={() => setVisao("dia")}
          >
            Dia
          </Botao>
          <CampoForm
            rotulo="Data referência"
            renderControle={({ id }) => (
              <input
                id={id}
                type="date"
                className="campo-input"
                value={dataBase}
                onChange={(e) => setDataBase(e.target.value)}
              />
            )}
          />
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Botao variante="secundario" tamanho="sm" onClick={() => void gerarTokenIcs()}>
            Gerar ou revogar link de calendário
          </Botao>
          {podeEscrever ? (
            <Botao
              variante="primario"
              icone={<Plus size={14} aria-hidden="true" />}
              onClick={() => setDrawerNovo(true)}
            >
              Novo compromisso
            </Botao>
          ) : null}
        </div>
      </div>

      {feedIcsUrl ? (
        <div className="cartao" style={{ display: "grid", gap: 6, padding: 12 }}>
          <strong style={{ fontSize: 13 }}>Link de calendário ativo (somente leitura)</strong>
          <input
            aria-label="URL do link de calendário"
            type="text"
            className="campo-input"
            readOnly
            value={feedIcsUrl}
          />
        </div>
      ) : null}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(220px, 250px) minmax(0, 1fr)",
          gap: 16,
          alignItems: "start",
        }}
      >
        <aside
          className="cartao"
          aria-label="Mini calendário e categorias"
          style={{ display: "grid", gap: 14 }}
        >
          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 8,
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              <span>
                {MESES_PT[mesBase]} {anoBase}
              </span>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(7, 1fr)",
                gap: 4,
                textAlign: "center",
                fontSize: 11,
              }}
            >
              {DIAS_SEMANA_CURTOS.map((d) => (
                <span key={d} style={{ color: "var(--muted)", fontWeight: 600 }}>
                  {d.slice(0, 1)}
                </span>
              ))}
              {diasMiniCalendario.map((iso, idx) =>
                iso ? (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setDataBase(iso)}
                    style={{
                      height: 26,
                      borderRadius: 6,
                      border: iso === hoje ? "1px solid var(--primary)" : "1px solid transparent",
                      backgroundColor: iso === dataBase ? "var(--primary)" : "transparent",
                      color: iso === dataBase ? "var(--on-primary)" : "var(--text)",
                      fontSize: 11,
                      cursor: "pointer",
                    }}
                  >
                    {Number.parseInt(iso.slice(8, 10), 10)}
                  </button>
                ) : (
                  <span key={`vazio-${String(idx)}`} />
                ),
              )}
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
            <strong
              style={{ fontSize: 12, color: "var(--muted)", display: "block", marginBottom: 8 }}
            >
              Categorias
            </strong>
            <div style={{ display: "grid", gap: 6 }}>
              {VISIBILIDADES_AGENDA.map((v) => (
                <label
                  key={v}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={filtroVisibilidade[v] !== false}
                    onChange={(e) =>
                      setFiltroVisibilidade((prev) => ({ ...prev, [v]: e.target.checked }))
                    }
                  />
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 999,
                      backgroundColor: COR_VISIBILIDADE[v] ?? "var(--s1)",
                    }}
                  />
                  <span>{v}</span>
                </label>
              ))}
            </div>
          </div>
        </aside>

        <section aria-label="Grade da agenda" style={{ minWidth: 0 }}>
          {carregando ? (
            <EstadoTela estado="carregando" titulo="Carregando compromissos..." />
          ) : erro ? (
            <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
          ) : filtrados.length === 0 ? (
            <EstadoTela
              estado="vazio"
              titulo="Sem compromissos neste recorte"
              descricao="Crie um compromisso manual ou alterne entre Dia, Semana e Mês."
            />
          ) : visao === "semana" ? (
            <div
              className="cartao"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(7, minmax(110px, 1fr))",
                gap: 8,
                overflowX: "auto",
              }}
            >
              {diasSemana.map((diaIso, idx) => {
                const doDia = filtrados.filter((ev) => ev.inicio.slice(0, 10) === diaIso);
                const ehHoje = diaIso === hoje;
                return (
                  <div
                    key={diaIso}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      padding: 8,
                      borderRadius: "var(--radius)",
                      backgroundColor: ehHoje ? "var(--surface-2)" : "transparent",
                      border: "1px solid var(--border)",
                      minHeight: 240,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        borderBottom: "1px solid var(--border)",
                        paddingBottom: 6,
                        fontSize: 12,
                      }}
                    >
                      <span style={{ color: "var(--muted)" }}>{DIAS_SEMANA_CURTOS[idx]}</span>
                      <strong style={{ color: ehHoje ? "var(--primary)" : "var(--text)" }}>
                        {diaIso.slice(8, 10)}
                      </strong>
                    </div>
                    {doDia.map((ev) => {
                      const cor = COR_VISIBILIDADE[ev.visibilidade] ?? "var(--s1)";
                      return (
                        <article
                          key={ev.id}
                          style={{
                            padding: 8,
                            borderRadius: 6,
                            backgroundColor: "var(--surface-2)",
                            borderLeft: `3px solid ${cor}`,
                            display: "grid",
                            gap: 4,
                            fontSize: 12,
                          }}
                        >
                          <strong>{ev.titulo}</strong>
                          <span style={{ color: "var(--muted)", fontSize: 11 }}>
                            {formatarDataHoraPtBr(ev.inicio)}
                          </span>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            <SeloStatus tom="info" texto={ev.visibilidade} />
                            <div style={{ display: "flex", gap: 4 }}>
                              <Botao
                                tamanho="sm"
                                variante="secundario"
                                onClick={() => setEventoDetalhe(ev)}
                              >
                                Detalhes
                              </Botao>
                              {podeEscrever && ev.origem === "manual" ? (
                                <Botao
                                  tamanho="sm"
                                  variante="perigo"
                                  onClick={() => setEventoExcluir(ev)}
                                >
                                  Excluir
                                </Botao>
                              ) : null}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                gap: 12,
              }}
            >
              {filtrados.map((ev) => {
                const cor = COR_VISIBILIDADE[ev.visibilidade] ?? "var(--s1)";
                return (
                  <article
                    key={ev.id}
                    className="cartao"
                    style={{
                      padding: 14,
                      display: "grid",
                      gap: 6,
                      borderLeft: `4px solid ${cor}`,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <strong style={{ fontSize: 14 }}>{ev.titulo}</strong>
                      <SeloStatus tom="info" texto={ev.visibilidade} />
                    </div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      {formatarDataHoraPtBr(ev.inicio)} até {formatarDataHoraPtBr(ev.fim)}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        fontSize: 12,
                      }}
                    >
                      <span>Origem: {ev.origem}</span>
                      <div style={{ display: "flex", gap: 6 }}>
                        <Botao
                          tamanho="sm"
                          variante="secundario"
                          onClick={() => setEventoDetalhe(ev)}
                        >
                          Detalhes
                        </Botao>
                        {podeEscrever && ev.origem === "manual" ? (
                          <Botao
                            tamanho="sm"
                            variante="perigo"
                            onClick={() => setEventoExcluir(ev)}
                          >
                            Excluir
                          </Botao>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <ConfirmacaoDialog
        aberto={eventoExcluir !== null}
        titulo="Excluir compromisso"
        mensagem={`Deseja excluir "${eventoExcluir?.titulo ?? ""}" da agenda?`}
        textoConfirmar="Excluir"
        destrutiva
        onCancelar={() => setEventoExcluir(null)}
        onConfirmar={() => {
          const alvo = eventoExcluir;
          setEventoExcluir(null);
          if (!alvo) {
            return;
          }
          void removerAgendaEventoApi(alvo.id)
            .then(() => {
              notificar("sucesso", "Compromisso removido.");
              return carregar();
            })
            .catch((causa: unknown) =>
              notificar(
                "erro",
                causa instanceof ErroApiCliente ? causa.message : "Erro ao excluir evento.",
              ),
            );
        }}
      />

      <Drawer
        aberto={drawerNovo}
        titulo="Novo compromisso na agenda"
        onFechar={() => setDrawerNovo(false)}
      >
        <form onSubmit={(e) => void criarEvento(e)} style={{ display: "grid", gap: 12 }}>
          <CampoForm
            rotulo="Título"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                className="campo-input"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Início"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="datetime-local"
                className="campo-input"
                value={inicio}
                onChange={(e) => setInicio(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Fim"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="datetime-local"
                className="campo-input"
                value={fim}
                onChange={(e) => setFim(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Visibilidade"
            renderControle={({ id }) => (
              <select
                id={id}
                className="campo-input"
                value={visibilidade}
                onChange={(e) => setVisibilidade(e.target.value as VisibilidadeAgenda)}
              >
                {VISIBILIDADES_AGENDA.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Repetição"
            renderControle={({ id }) => (
              <select
                id={id}
                className="campo-input"
                value={recorrencia}
                onChange={(e) => setRecorrencia(e.target.value as RegraRecorrenciaAgenda | "")}
              >
                <option value="">Sem repetição</option>
                {REGRAS_RECORRENCIA_AGENDA.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            )}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setDrawerNovo(false)}>
              Cancelar
            </Botao>
            <Botao type="submit" variante="primario">
              Salvar compromisso
            </Botao>
          </div>
        </form>
      </Drawer>
      <Drawer
        aberto={eventoDetalhe !== null}
        titulo={eventoDetalhe ? eventoDetalhe.titulo : "Detalhes do compromisso"}
        onFechar={() => setEventoDetalhe(null)}
      >
        {eventoDetalhe ? (
          <div style={{ display: "grid", gap: 12 }}>
            <div style={{ fontSize: 13, color: "var(--muted)" }}>
              {formatarDataHoraPtBr(eventoDetalhe.inicio)} até{" "}
              {formatarDataHoraPtBr(eventoDetalhe.fim)}
            </div>
            {eventoDetalhe.descricao ? (
              <p style={{ margin: 0, fontSize: 13 }}>{eventoDetalhe.descricao}</p>
            ) : null}
            <ObservacoesPainel
              alvo="evento"
              id={eventoDetalhe.id}
              podeEscrever={podeEscrever}
              usuarioId={usuarioId}
            />
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
