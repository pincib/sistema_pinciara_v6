import {
  formatarReais,
  INDICES_REAJUSTE,
  type IndiceReajuste,
  TIPOS_GARANTIA,
  type TipoGarantia,
} from "@pinciara/shared";
import { FileText } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { useParams } from "react-router";
import { ErroApiCliente, type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";
import { pbParaTextoPercentual } from "../cadastros/cadastrosApi.js";
import { formatarDataPtBr } from "../design/formatadores.js";
import {
  Botao,
  CampoForm,
  ConfirmacaoDialog,
  EstadoTela,
  FaixaPendencia,
  FormSecao,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../design/index.js";
import {
  adicionarGarantiaApi,
  aplicarReajusteContratoApi,
  ativarContratoApi,
  buscarContratoApi,
  type ContratoDto,
  type ContratoEventoDto,
  listarLinhaTempoContratoApi,
  type ReajusteDto,
  registrarAditivoContratoApi,
  rescindirContratoApi,
  type SimulacaoRescisaoDto,
  simularRescisaoContratoApi,
} from "./contratosApi.js";

const ABAS_FICHA = [
  { id: "prontuario", rotulo: "Prontuário e Aditivos" },
  { id: "timeline", rotulo: "Linha do tempo" },
  { id: "garantias", rotulo: "Garantias" },
  { id: "reajustes", rotulo: "Reajustes" },
  { id: "rescisao", rotulo: "Rescisão" },
] as const;

export function ContratoFichaPage({ sessao }: { sessao: RespostaSessao }) {
  const { id } = useParams<{ id: string }>();
  const { notificar } = useToast();
  const podeEscrever = temPermissaoSessao(sessao, "contratos", "escrever");

  const [contrato, setContrato] = useState<ContratoDto | null>(null);
  const [eventos, setEventos] = useState<ContratoEventoDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [aba, setAba] = useState<(typeof ABAS_FICHA)[number]["id"]>("prontuario");

  const [aditivoDesc, setAditivoDesc] = useState("");
  const [garantiaTipo, setGarantiaTipo] = useState<TipoGarantia>("sem_garantia");
  const [garantiaFiadorId, setGarantiaFiadorId] = useState("");
  const [garantiaObs, setGarantiaObs] = useState("");
  const [avisoCaucao, setAvisoCaucao] = useState<string | null>(null);

  const [compReajuste, setCompReajuste] = useState("2026-12");
  const [indReajuste, setIndReajuste] = useState<IndiceReajuste>("IGP-M");
  const [permitirDeflacao, setPermitirDeflacao] = useState(false);
  const [reajusteAplicado, setReajusteAplicado] = useState<ReajusteDto | null>(null);

  const [dataRescisao, setDataRescisao] = useState("2026-12-15");
  const [simulacao, setSimulacao] = useState<SimulacaoRescisaoDto | null>(null);
  const [confirmarRescisao, setConfirmarRescisao] = useState(false);

  const carregar = useCallback(async () => {
    if (!id) {
      return;
    }
    const idNum = Number.parseInt(id, 10);
    setCarregando(true);
    setErro(null);
    try {
      const [c, tl] = await Promise.all([
        buscarContratoApi(idNum),
        listarLinhaTempoContratoApi(idNum).catch(() => []),
      ]);
      setContrato(c);
      setIndReajuste(c.indice_reajuste);
      setEventos(tl);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar contrato.");
    } finally {
      setCarregando(false);
    }
  }, [id]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function ativar(): Promise<void> {
    if (!contrato) {
      return;
    }
    try {
      const atualizado = await ativarContratoApi(contrato.id);
      setContrato(atualizado);
      notificar("sucesso", "Contrato ativado.");
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao ativar.");
    }
  }

  async function adicionarAditivo(evento: FormEvent): Promise<void> {
    evento.preventDefault();
    if (!contrato) {
      return;
    }
    try {
      await registrarAditivoContratoApi(contrato.id, {
        versao: contrato.versao,
        descricao: aditivoDesc,
      });
      setAditivoDesc("");
      notificar("sucesso", "Aditivo registrado na linha do tempo.");
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro no aditivo.");
    }
  }

  async function salvarGarantia(evento: FormEvent): Promise<void> {
    evento.preventDefault();
    if (!contrato) {
      return;
    }
    setAvisoCaucao(null);
    try {
      const g = await adicionarGarantiaApi(contrato.id, {
        tipo: garantiaTipo,
        fiador_pessoa_id:
          garantiaTipo === "fiador" && garantiaFiadorId
            ? Number.parseInt(garantiaFiadorId, 10)
            : null,
        observacoes: garantiaObs.trim() || null,
      });
      if (g.aviso_regra) {
        setAvisoCaucao(g.aviso_regra);
      }
      setGarantiaObs("");
      notificar("sucesso", "Garantia vinculada ao contrato.");
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Falha na garantia.");
    }
  }

  async function aplicarReajuste(evento: FormEvent): Promise<void> {
    evento.preventDefault();
    if (!contrato) {
      return;
    }
    try {
      const r = await aplicarReajusteContratoApi(contrato.id, {
        competencia: compReajuste,
        indice: indReajuste,
        permitir_deflacao: permitirDeflacao,
      });
      setReajusteAplicado(r);
      notificar("sucesso", "Reajuste aplicado ao contrato.");
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Falha no reajuste.");
    }
  }

  async function simularRescisao(): Promise<void> {
    if (!contrato) {
      return;
    }
    try {
      setSimulacao(await simularRescisaoContratoApi(contrato.id, dataRescisao));
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Falha na simulação.");
    }
  }

  async function efetivarRescisao(): Promise<void> {
    if (!contrato) {
      return;
    }
    try {
      await rescindirContratoApi(contrato.id, {
        versao: contrato.versao,
        data_rescisao: dataRescisao,
      });
      setConfirmarRescisao(false);
      notificar("sucesso", "Contrato rescindido.");
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao rescindir.");
      setConfirmarRescisao(false);
    }
  }

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Carregando contrato..." />;
  }
  if (erro || !contrato) {
    return (
      <EstadoTela
        estado="erro"
        mensagem={erro ?? "Contrato não encontrado"}
        onTentarNovamente={() => void carregar()}
      />
    );
  }

  return (
    <section aria-labelledby="titulo-ficha-contrato">
      <header className="lista-cabecalho" style={{ marginBottom: 16 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h1 id="titulo-ficha-contrato" className="titulo-pagina" style={{ margin: 0 }}>
              {contrato.codigo} - {contrato.imovel_codigo}
            </h1>
            <SeloStatus
              tom={
                contrato.status === "ativo"
                  ? "ok"
                  : contrato.status === "pendente"
                    ? "aviso"
                    : "neutro"
              }
              texto={contrato.status}
            />
          </div>
          <p className="texto-apoio">
            Aluguel:{" "}
            <strong className="num">{formatarReais(BigInt(contrato.aluguel_centavos))}</strong> |
            Vigência: {formatarDataPtBr(contrato.inicio)} a {formatarDataPtBr(contrato.fim)} |
            Índice: {contrato.indice_reajuste}
          </p>
        </div>

        <div className="lista-acoes">
          <a
            className="btn"
            href={`/api/v1/contratos/${contrato.id}/documentos/modelo.pdf`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ textDecoration: "none" }}
          >
            <FileText size={15} aria-hidden="true" />
            <span>Emitir contrato PDF</span>
          </a>
          {podeEscrever && contrato.status === "pendente" ? (
            <Botao variante="primario" onClick={() => void ativar()}>
              Ativar contrato
            </Botao>
          ) : null}
        </div>
      </header>

      {contrato.status === "pendente" ? (
        <div style={{ marginBottom: 12 }}>
          <FaixaPendencia mensagem="Contrato pendente: revise a garantia vinculada antes da ativação definitiva." />
        </div>
      ) : null}

      <div role="tablist" aria-label="Abas do contrato" className="admin-tabs">
        {ABAS_FICHA.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={aba === a.id}
            className="admin-tab-btn"
            onClick={() => setAba(a.id)}
          >
            {a.rotulo}
          </button>
        ))}
      </div>

      {aba === "prontuario" ? (
        <div style={{ display: "grid", gap: 16 }}>
          <TabelaDados
            legenda="Inquilinos e cotas"
            linhas={contrato.inquilinos}
            obterId={(i) => i.pessoa_id}
            colunas={[
              { chave: "codigo", titulo: "Código", renderizar: (i) => i.codigo },
              { chave: "nome", titulo: "Inquilino", renderizar: (i) => i.nome },
              {
                chave: "cota",
                titulo: "Cota (%)",
                numerica: true,
                renderizar: (i) => `${pbParaTextoPercentual(i.cota_pb)}%`,
              },
            ]}
          />

          {podeEscrever ? (
            <section className="cartao" aria-label="Registrar aditivo">
              <h2 className="titulo-pagina">Registrar aditivo</h2>
              <form
                onSubmit={(e) => void adicionarAditivo(e)}
                style={{ display: "flex", gap: 10, alignItems: "flex-end" }}
              >
                <CampoForm
                  rotulo="Descrição do aditivo"
                  obrigatorio
                  renderControle={({ id: cid }) => (
                    <input
                      id={cid}
                      type="text"
                      className="campo-input"
                      value={aditivoDesc}
                      onChange={(e) => setAditivoDesc(e.target.value)}
                    />
                  )}
                />
                <Botao type="submit" variante="primario">
                  Registrar aditivo
                </Botao>
              </form>
            </section>
          ) : null}
        </div>
      ) : aba === "timeline" ? (
        <section className="cartao" aria-label="Linha do tempo do contrato">
          <h2 className="titulo-pagina">Linha do tempo append-only</h2>
          {eventos.length === 0 ? (
            <p className="texto-apoio">Sem eventos registrados.</p>
          ) : (
            <ul>
              {eventos.map((ev) => {
                const reajId = ev.payload?.reajuste_id as number | undefined;
                return (
                  <li key={ev.id} style={{ marginBottom: 8 }}>
                    <strong>{ev.tipo}</strong> ({formatarDataPtBr(ev.data_evento)})
                    {reajId ? (
                      <>
                        {" "}
                        -{" "}
                        <a
                          href={`/api/v1/contratos/${contrato.id}/reajustes/${reajId}/carta.pdf`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Carta de reajuste PDF
                        </a>
                      </>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : aba === "garantias" ? (
        <section className="cartao" aria-label="Garantia do contrato">
          <h2 className="titulo-pagina">Garantia locatícia</h2>
          {avisoCaucao ? (
            <div style={{ marginBottom: 12 }}>
              <FaixaPendencia mensagem={`Regra caução (P11): ${avisoCaucao}`} />
            </div>
          ) : null}
          {podeEscrever ? (
            <form onSubmit={(e) => void salvarGarantia(e)}>
              <FormSecao titulo="Vincular garantia" colunas={2}>
                <CampoForm
                  rotulo="Modalidade de garantia"
                  renderControle={({ id: cid }) => (
                    <select
                      id={cid}
                      className="campo-input"
                      value={garantiaTipo}
                      onChange={(e) => setGarantiaTipo(e.target.value as TipoGarantia)}
                    >
                      {TIPOS_GARANTIA.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  )}
                />
                {garantiaTipo === "fiador" ? (
                  <CampoForm
                    rotulo="ID do fiador"
                    obrigatorio
                    renderControle={({ id: cid }) => (
                      <input
                        id={cid}
                        type="number"
                        className="campo-input"
                        value={garantiaFiadorId}
                        onChange={(e) => setGarantiaFiadorId(e.target.value)}
                      />
                    )}
                  />
                ) : null}
                <CampoForm
                  rotulo="Observações da garantia"
                  renderControle={({ id: cid }) => (
                    <input
                      id={cid}
                      type="text"
                      className="campo-input"
                      value={garantiaObs}
                      onChange={(e) => setGarantiaObs(e.target.value)}
                    />
                  )}
                />
              </FormSecao>
              <Botao type="submit" variante="primario">
                Salvar garantia
              </Botao>
            </form>
          ) : null}
        </section>
      ) : aba === "reajustes" ? (
        <section className="cartao" aria-label="Reajuste contratual">
          <h2 className="titulo-pagina">Aplicar reajuste anual</h2>
          <form onSubmit={(e) => void aplicarReajuste(e)}>
            <FormSecao titulo="Parâmetros do reajuste" colunas={2}>
              <CampoForm
                rotulo="Competência de reajuste"
                obrigatorio
                renderControle={({ id: cid }) => (
                  <input
                    id={cid}
                    type="text"
                    className="campo-input"
                    value={compReajuste}
                    onChange={(e) => setCompReajuste(e.target.value)}
                  />
                )}
              />
              <CampoForm
                rotulo="Índice"
                renderControle={({ id: cid }) => (
                  <select
                    id={cid}
                    className="campo-input"
                    value={indReajuste}
                    onChange={(e) => setIndReajuste(e.target.value as IndiceReajuste)}
                  >
                    {INDICES_REAJUSTE.map((ind) => (
                      <option key={ind} value={ind}>
                        {ind}
                      </option>
                    ))}
                  </select>
                )}
              />
              <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <input
                  type="checkbox"
                  checked={permitirDeflacao}
                  onChange={(e) => setPermitirDeflacao(e.target.checked)}
                />
                <span>Permitir deflação neste reajuste</span>
              </label>
            </FormSecao>
            <Botao type="submit" variante="primario">
              Aplicar reajuste
            </Botao>
          </form>

          {reajusteAplicado ? (
            <div style={{ marginTop: 14 }}>
              <a
                className="btn"
                href={`/api/v1/contratos/${contrato.id}/reajustes/${reajusteAplicado.id}/carta.pdf`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ textDecoration: "none" }}
              >
                <FileText size={15} aria-hidden="true" />
                <span>Carta de reajuste PDF</span>
              </a>
            </div>
          ) : null}
        </section>
      ) : (
        <section className="cartao" aria-label="Simulação e rescisão contratual">
          <h2 className="titulo-pagina">Cálculo de rescisão (Lei 8.245/91)</h2>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-end", marginBottom: 14 }}>
            <CampoForm
              rotulo="Data da rescisão"
              renderControle={({ id: cid }) => (
                <input
                  id={cid}
                  type="date"
                  className="campo-input"
                  value={dataRescisao}
                  onChange={(e) => setDataRescisao(e.target.value)}
                />
              )}
            />
            <Botao variante="secundario" onClick={() => void simularRescisao()}>
              Simular rescisão
            </Botao>
            {podeEscrever ? (
              <Botao variante="perigo" onClick={() => setConfirmarRescisao(true)}>
                Efetivar rescisão
              </Botao>
            ) : null}
          </div>

          {simulacao ? (
            <div className="cartao" style={{ backgroundColor: "var(--surface-2)" }}>
              <p style={{ margin: "0 0 6px" }}>
                Dias do contrato: <strong>{simulacao.dias_do_contrato}</strong> | Cumpridos:{" "}
                <strong>{simulacao.dias_cumpridos}</strong> | Restantes:{" "}
                <strong>{simulacao.dias_que_faltam}</strong>
              </p>
              <p style={{ margin: 0 }}>
                Multa proporcional calculada:{" "}
                <strong className="num">
                  {formatarReais(BigInt(simulacao.multa_proporcional_centavos))}
                </strong>
              </p>
            </div>
          ) : null}
        </section>
      )}

      <ConfirmacaoDialog
        aberto={confirmarRescisao}
        titulo="Efetivar rescisão do contrato"
        mensagem={`Confirmar rescisão definitiva de ${contrato.codigo} na data ${dataRescisao}?`}
        destrutiva
        onConfirmar={() => void efetivarRescisao()}
        onCancelar={() => setConfirmarRescisao(false)}
      />
    </section>
  );
}
