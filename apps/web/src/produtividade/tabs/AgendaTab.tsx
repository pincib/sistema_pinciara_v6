import {
  dataHojeSaoPaulo,
  REGRAS_RECORRENCIA_AGENDA,
  type RegraRecorrenciaAgenda,
  VISIBILIDADES_AGENDA,
  type VisibilidadeAgenda,
} from "@pinciara/shared";
import { type FormEvent, useCallback, useEffect, useState } from "react";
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
import {
  type AgendaEventoDto,
  criarAgendaEventoApi,
  listarAgendaApi,
  removerAgendaEventoApi,
  revogarTokenIcsApi,
} from "../produtividadeApi.js";

export function AgendaTab({ podeEscrever }: { podeEscrever: boolean }) {
  const { notificar } = useToast();
  const hoje = dataHojeSaoPaulo();
  const [visao, setVisao] = useState<"semana" | "mes" | "dia">("semana");
  const [dataBase, setDataBase] = useState(hoje);
  const [eventos, setEventos] = useState<AgendaEventoDto[]>([]);
  const [feedIcsUrl, setFeedIcsUrl] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [drawerNovo, setDrawerNovo] = useState(false);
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

  const filtrados = eventos.filter((ev) => {
    const dt = ev.inicio.slice(0, 10);
    if (visao === "dia") {
      return dt === dataBase;
    }
    if (visao === "mes") {
      return dt.slice(0, 7) === dataBase.slice(0, 7);
    }
    const baseUtc = new Date(`${dataBase}T12:00:00Z`);
    const diaSemana = baseUtc.getUTCDay();
    const inicioSemana = new Date(baseUtc.getTime() - diaSemana * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const fimSemana = new Date(baseUtc.getTime() + (6 - diaSemana) * 86_400_000)
      .toISOString()
      .slice(0, 10);
    return dt >= inicioSemana && dt <= fimSemana;
  });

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
            <Botao onClick={() => setDrawerNovo(true)}>Novo compromisso</Botao>
          ) : null}
        </div>
      </div>

      {feedIcsUrl ? (
        <div className="cartao" style={{ display: "grid", gap: 6, padding: 12 }}>
          <strong style={{ fontSize: 13 }}>Link de calendário ativo (somente leitura)</strong>
          <input aria-label="URL do link de calendário" type="text" readOnly value={feedIcsUrl} />
        </div>
      ) : null}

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
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
            gap: 12,
          }}
        >
          {filtrados.map((ev) => (
            <article
              key={ev.id}
              className="cartao"
              style={{ padding: 14, display: "grid", gap: 6 }}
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
                {podeEscrever && ev.origem === "manual" ? (
                  <Botao tamanho="sm" variante="perigo" onClick={() => setEventoExcluir(ev)}>
                    Excluir
                  </Botao>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}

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
            <Botao type="submit">Salvar compromisso</Botao>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
