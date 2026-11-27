import { dataHojeSaoPaulo, formatarReais, TIPOS_RAZAO, type TipoRazao } from "@pinciara/shared";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import { formatarDataHoraPtBr, formatarDataPtBr } from "../../design/formatadores.js";
import {
  Botao,
  CampoForm,
  Drawer,
  EstadoTela,
  FaixaPendencia,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../../design/index.js";
import {
  type FechamentoItemDto,
  fecharCompetenciaApi,
  listarFechamentosApi,
  listarRazaoApi,
  type RegistroRazaoDto,
  reabrirCompetenciaApi,
  type SimulacaoFechamentoDto,
  simularFechamentoApi,
  type VerificacaoRazaoDto,
  verificarRazaoApi,
} from "../financeiroApi.js";

export function RazaoFechamentoTab({
  podeEscrever,
  ehGestor,
}: {
  podeEscrever: boolean;
  ehGestor: boolean;
}) {
  const { notificar } = useToast();
  const [compFiltro, setCompFiltro] = useState("");
  const [tipoFiltro, setTipoFiltro] = useState<TipoRazao | "">("");
  const [razao, setRazao] = useState<RegistroRazaoDto[]>([]);
  const [saldoAtual, setSaldoAtual] = useState("0");
  const [verificacao, setVerificacao] = useState<VerificacaoRazaoDto | null>(null);

  const [compFechar, setCompFechar] = useState(dataHojeSaoPaulo().slice(0, 7));
  const [fechamentos, setFechamentos] = useState<FechamentoItemDto[]>([]);
  const [simulacao, setSimulacao] = useState<SimulacaoFechamentoDto | null>(null);
  const [reabrirComp, setReabrirComp] = useState<string | null>(null);
  const [motivoReabertura, setMotivoReabertura] = useState("");
  const [justificativaFechamento, setJustificativaFechamento] = useState("");

  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [razRes, fechRes] = await Promise.all([
        listarRazaoApi({
          competencia: compFiltro.trim() || undefined,
          tipo: tipoFiltro,
        }),
        listarFechamentosApi(),
      ]);
      setRazao(razRes.dados);
      setSaldoAtual(razRes.saldo_atual_centavos);
      setFechamentos(fechRes.dados);
    } catch (causa) {
      setErro(
        causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar razão e fechamentos.",
      );
    } finally {
      setCarregando(false);
    }
  }, [compFiltro, tipoFiltro]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function verificarCadeia() {
    try {
      const res = await verificarRazaoApi();
      setVerificacao(res);
      if (res.integra) {
        notificar("sucesso", "Cadeia de hashes do razão verificada sem divergências.");
      } else {
        notificar("erro", res.motivo ?? "Divergência detectada na cadeia do razão.");
      }
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao verificar razão.",
      );
    }
  }

  async function simularFechamento() {
    try {
      const res = await simularFechamentoApi(compFechar.trim());
      setSimulacao(res);
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao simular fechamento.",
      );
    }
  }

  async function fecharMes() {
    if (simulacao && simulacao.avisos.length > 0 && justificativaFechamento.trim().length < 5) {
      notificar("erro", "Informe uma justificativa (mínimo 5 caracteres) para fechar com avisos.");
      return;
    }
    try {
      await fecharCompetenciaApi(
        compFechar.trim(),
        justificativaFechamento.trim() || undefined,
      );
      notificar("sucesso", `Competência ${compFechar} fechada.`);
      setSimulacao(null);
      setJustificativaFechamento("");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao fechar competência.",
      );
    }
  }

  async function confirmarReabertura(e: FormEvent) {
    e.preventDefault();
    if (!reabrirComp || motivoReabertura.trim().length < 5) {
      notificar("erro", "Motivo da reabertura deve ter ao menos 5 caracteres.");
      return;
    }
    try {
      await reabrirCompetenciaApi(reabrirComp, motivoReabertura.trim());
      notificar("sucesso", `Competência ${reabrirComp} reaberta.`);
      setReabrirComp(null);
      setMotivoReabertura("");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao reabrir competência.",
      );
    }
  }

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Carregando razão e fechamentos..." />;
  }
  if (erro) {
    return <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />;
  }

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <section className="cartao" style={{ display: "grid", gap: 12 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 15 }}>Fechamento mensal</h3>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--muted)" }}>
              Simule antes de fechar para enxergar bloqueios e pendências em aberto.
            </p>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
            <CampoForm
              rotulo="Competência"
              renderControle={({ id }) => (
                <input
                  id={id}
                  type="text"
                  value={compFechar}
                  onChange={(e) => setCompFechar(e.target.value)}
                  placeholder="2026-11"
                />
              )}
            />
            <Botao variante="secundario" onClick={() => void simularFechamento()}>
              Simular fechamento
            </Botao>
            <Botao
              disabled={!podeEscrever || !simulacao?.pode_fechar}
              onClick={() => void fecharMes()}
            >
              Fechar mês
            </Botao>
          </div>
        </div>

        {simulacao ? (
          <div style={{ display: "grid", gap: 10 }}>
            {simulacao.avisos.length > 0 ? (
              <CampoForm
                rotulo="Justificativa para fechar com avisos"
                obrigatorio
                renderControle={({ id, required }) => (
                  <input
                    id={id}
                    type="text"
                    value={justificativaFechamento}
                    onChange={(e) => setJustificativaFechamento(e.target.value)}
                    placeholder="Explique o motivo para fechar mesmo com avisos..."
                    required={required}
                  />
                )}
              />
            ) : null}
            {simulacao.bloqueios.length > 0 ? (
              <FaixaPendencia
                mensagem={`Bloqueios (${simulacao.competencia}): ${simulacao.bloqueios.map((b) => b.mensagem).join(" | ")}`}
              />
            ) : null}
            {simulacao.avisos.length > 0 ? (
              <div
                className="cartao"
                style={{ padding: 10, background: "var(--surface-2)", fontSize: 13 }}
              >
                <strong>Avisos:</strong> {simulacao.avisos.map((a) => a.mensagem).join(" | ")}
              </div>
            ) : null}
            <div style={{ fontSize: 13, color: "var(--muted)" }}>
              Cobranças: {simulacao.resumo.cobrancas_pagas}/{simulacao.resumo.total_cobrancas} pagas
              {" · "}Repasses transferidos: {simulacao.resumo.repasses_transferidos}/
              {simulacao.resumo.repasses_total} · Lançamentos no razão:{" "}
              {simulacao.resumo.lancamentos_razao}
            </div>
          </div>
        ) : null}

        {fechamentos.length > 0 ? (
          <TabelaDados
            legenda="Histórico de fechamentos mensais"
            linhas={fechamentos}
            obterId={(f) => f.competencia}
            colunas={[
              { chave: "comp", titulo: "Competência", renderizar: (f) => f.competencia },
              {
                chave: "st",
                titulo: "Status",
                renderizar: (f) => (
                  <SeloStatus
                    tom={
                      f.status === "fechado" ? "ok" : f.status === "reaberto" ? "aviso" : "neutro"
                    }
                    texto={f.status}
                  />
                ),
              },
              {
                chave: "fechado_em",
                titulo: "Fechado em",
                renderizar: (f) => (f.fechado_em ? formatarDataHoraPtBr(f.fechado_em) : "-"),
              },
              {
                chave: "motivo",
                titulo: "Motivo de reabertura",
                renderizar: (f) => f.motivo_reabertura ?? "-",
              },
              {
                chave: "acoes",
                titulo: "Ações",
                renderizar: (f) =>
                  ehGestor && f.status === "fechado" ? (
                    <Botao
                      tamanho="sm"
                      variante="secundario"
                      onClick={() => {
                        setReabrirComp(f.competencia);
                        setMotivoReabertura("");
                      }}
                    >
                      Reabrir
                    </Botao>
                  ) : (
                    "-"
                  ),
              },
            ]}
          />
        ) : null}
      </section>

      <section className="cartao" style={{ display: "grid", gap: 12 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 15 }}>Razão contábil imutável</h3>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--muted)" }}>
              Saldo acumulado atual:{" "}
              <strong className="num">{formatarReais(BigInt(saldoAtual))}</strong>
            </p>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
            <CampoForm
              rotulo="Competência"
              renderControle={({ id }) => (
                <input
                  id={id}
                  type="text"
                  value={compFiltro}
                  onChange={(e) => setCompFiltro(e.target.value)}
                  placeholder="2026-11"
                />
              )}
            />
            <CampoForm
              rotulo="Tipo"
              renderControle={({ id }) => (
                <select
                  id={id}
                  value={tipoFiltro}
                  onChange={(e) => setTipoFiltro(e.target.value as TipoRazao | "")}
                >
                  <option value="">Todos</option>
                  {TIPOS_RAZAO.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              )}
            />
            <Botao variante="secundario" onClick={() => void verificarCadeia()}>
              Verificar integridade
            </Botao>
          </div>
        </div>

        {verificacao ? (
          <div
            role="status"
            style={{
              padding: "10px 12px",
              borderRadius: 6,
              border: `1px solid ${verificacao.integra ? "var(--ok)" : "var(--danger)"}`,
              fontSize: 13,
            }}
          >
            {verificacao.integra
              ? `Cadeia íntegra: ${verificacao.total} lançamento(s) verificado(s), saldo final ${formatarReais(BigInt(verificacao.saldo_final_centavos))}.`
              : `Falha de integridade no seq ${verificacao.primeiroErroSeq ?? "?"}: ${verificacao.motivo ?? "hash divergente"}.`}
          </div>
        ) : null}

        {razao.length === 0 ? (
          <EstadoTela
            estado="vazio"
            titulo="Sem lançamentos no razão"
            descricao="Os lançamentos surgem em baixas, estornos, repasses e despesas."
          />
        ) : (
          <TabelaDados
            legenda="Lançamentos imutáveis do razão"
            linhas={razao}
            obterId={(r) => r.id}
            colunas={[
              { chave: "seq", titulo: "Seq", numerica: true, renderizar: (r) => r.seq },
              { chave: "data", titulo: "Data", renderizar: (r) => formatarDataPtBr(r.data) },
              { chave: "tipo", titulo: "Tipo", renderizar: (r) => r.tipo },
              { chave: "cat", titulo: "Categoria", renderizar: (r) => r.categoria },
              { chave: "desc", titulo: "Descrição", renderizar: (r) => r.descricao ?? "-" },
              {
                chave: "val",
                titulo: "Valor",
                numerica: true,
                renderizar: (r) => formatarReais(BigInt(r.valor_centavos)),
              },
              {
                chave: "saldo",
                titulo: "Saldo",
                numerica: true,
                renderizar: (r) => formatarReais(BigInt(r.saldo_acumulado_centavos)),
              },
              { chave: "hash", titulo: "Hash", renderizar: (r) => r.hash.slice(0, 10) },
            ]}
          />
        )}
      </section>

      <Drawer
        aberto={reabrirComp !== null}
        titulo={reabrirComp ? `Reabrir competência ${reabrirComp}` : "Reabrir competência"}
        onFechar={() => setReabrirComp(null)}
      >
        <form onSubmit={(e) => void confirmarReabertura(e)} style={{ display: "grid", gap: 12 }}>
          <CampoForm
            rotulo="Motivo da reabertura"
            obrigatorio
            ajuda="Obrigatório para trilha de auditoria e ajuste no razão (mínimo 5 caracteres)."
            renderControle={({ id, ariaDescribedBy, required }) => (
              <textarea
                id={id}
                aria-describedby={ariaDescribedBy}
                rows={3}
                value={motivoReabertura}
                onChange={(e) => setMotivoReabertura(e.target.value)}
                required={required}
              />
            )}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setReabrirComp(null)}>
              Cancelar
            </Botao>
            <Botao type="submit" variante="perigo">
              Confirmar reabertura
            </Botao>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
