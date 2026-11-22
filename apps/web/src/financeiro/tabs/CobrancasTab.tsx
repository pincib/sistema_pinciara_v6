import {
  converterReaisParaCentavos,
  dataHojeSaoPaulo,
  FORMAS_PAGAMENTO_BAIXA,
  type FormaPagamentoBaixa,
  formatarReais,
  STATUS_COBRANCA,
  type StatusCobranca,
  TIPOS_ITEM_COBRANCA,
  type TipoItemCobranca,
} from "@pinciara/shared";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import { formatarDataPtBr } from "../../design/formatadores.js";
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
  adicionarRubricaApi,
  buscarCobrancaApi,
  type CobrancaDto,
  estornarBaixaApi,
  gerarCobrancasCompetenciaApi,
  listarCobrancasApi,
  registrarBaixaApi,
  type SimulacaoEncargosDto,
  simularEncargosApi,
} from "../financeiroApi.js";

function parseReaisSeguro(texto: string): bigint | null {
  try {
    return converterReaisParaCentavos(texto);
  } catch {
    return null;
  }
}

function centavosParaInput(centavosStr: string): string {
  const v = BigInt(centavosStr);
  const abs = v < 0n ? -v : v;
  const inteiro = (abs / 100n).toString();
  const dec = (abs % 100n).toString().padStart(2, "0");
  return `${v < 0n ? "-" : ""}${inteiro},${dec}`;
}

export function CobrancasTab({
  podeEscrever,
  aoMudarDados,
}: {
  podeEscrever: boolean;
  aoMudarDados: () => void;
}) {
  const { notificar } = useToast();
  const hoje = dataHojeSaoPaulo();
  const [competencia, setCompetencia] = useState(hoje.slice(0, 7));
  const [statusFiltro, setStatusFiltro] = useState<StatusCobranca | "">("");
  const [cobrancas, setCobrancas] = useState<CobrancaDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [detalheCobranca, setDetalheCobranca] = useState<CobrancaDto | null>(null);
  const [rubricaTipo, setRubricaTipo] = useState<TipoItemCobranca>("condominio");
  const [rubricaDesc, setRubricaDesc] = useState("");
  const [rubricaValor, setRubricaValor] = useState("0,00");
  const [estornoBaixaId, setEstornoBaixaId] = useState<number | null>(null);
  const [motivoEstorno, setMotivoEstorno] = useState("");

  const [baixaAlvo, setBaixaAlvo] = useState<CobrancaDto | null>(null);
  const [dataPagamento, setDataPagamento] = useState(hoje);
  const [simulacao, setSimulacao] = useState<SimulacaoEncargosDto | null>(null);
  const [simulando, setSimulando] = useState(false);
  const [valorPago, setValorPago] = useState("");
  const [forma, setForma] = useState<FormaPagamentoBaixa>("pix");
  const [obsBaixa, setObsBaixa] = useState("");
  const [erroBaixa, setErroBaixa] = useState<string | null>(null);
  const [enviandoBaixa, setEnviandoBaixa] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const res = await listarCobrancasApi({
        competencia: competencia.trim() || undefined,
        status: statusFiltro,
      });
      setCobrancas(res.dados);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar cobranças.");
    } finally {
      setCarregando(false);
    }
  }, [competencia, statusFiltro]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    if (!baixaAlvo || !dataPagamento) {
      return;
    }
    let ativo = true;
    setSimulando(true);
    setErroBaixa(null);
    void simularEncargosApi(baixaAlvo.id, dataPagamento)
      .then((res) => {
        if (!ativo) {
          return;
        }
        setSimulacao(res);
        setValorPago(centavosParaInput(res.total_devido_centavos));
      })
      .catch((causa) => {
        if (!ativo) {
          return;
        }
        setSimulacao(null);
        setErroBaixa(
          causa instanceof ErroApiCliente ? causa.message : "Falha ao simular encargos.",
        );
      })
      .finally(() => {
        if (ativo) {
          setSimulando(false);
        }
      });
    return () => {
      ativo = false;
    };
  }, [baixaAlvo, dataPagamento]);

  async function gerarMes() {
    const comp = competencia.trim();
    if (!/^\d{4}-\d{2}$/.test(comp)) {
      notificar("erro", "Informe a competência no formato AAAA-MM.");
      return;
    }
    try {
      const res = await gerarCobrancasCompetenciaApi(comp);
      notificar(
        "sucesso",
        `Competência ${comp}: ${res.criadas} gerada(s), ${res.existentes} já existente(s).`,
      );
      await carregar();
      aoMudarDados();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao gerar cobranças.",
      );
    }
  }

  async function abrirDetalhes(id: number) {
    try {
      const cb = await buscarCobrancaApi(id);
      setDetalheCobranca(cb);
      setEstornoBaixaId(null);
      setMotivoEstorno("");
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar cobrança.",
      );
    }
  }

  async function enviarRubrica(e: FormEvent) {
    e.preventDefault();
    if (!detalheCobranca) {
      return;
    }
    const cent = parseReaisSeguro(rubricaValor);
    if (cent === null || cent <= 0n || rubricaDesc.trim().length < 2) {
      notificar("erro", "Informe descrição e valor positivo para a rubrica.");
      return;
    }
    try {
      const atualizada = await adicionarRubricaApi(detalheCobranca.id, {
        tipo: rubricaTipo,
        descricao: rubricaDesc.trim(),
        valor_centavos: cent.toString(),
        repassavel: false,
      });
      setDetalheCobranca(atualizada);
      setRubricaDesc("");
      setRubricaValor("0,00");
      notificar("sucesso", "Rubrica incluída na cobrança.");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao incluir rubrica.",
      );
    }
  }

  async function confirmarEstorno(e: FormEvent) {
    e.preventDefault();
    if (!detalheCobranca || estornoBaixaId === null) {
      return;
    }
    if (motivoEstorno.trim().length < 3) {
      notificar("erro", "Informe um motivo com ao menos 3 caracteres.");
      return;
    }
    try {
      await estornarBaixaApi(estornoBaixaId, motivoEstorno.trim());
      notificar("sucesso", "Baixa estornada com lançamento inverso no razão.");
      setEstornoBaixaId(null);
      setMotivoEstorno("");
      await abrirDetalhes(detalheCobranca.id);
      await carregar();
      aoMudarDados();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao estornar baixa.",
      );
    }
  }

  async function confirmarBaixa(e: FormEvent) {
    e.preventDefault();
    if (!baixaAlvo) {
      return;
    }
    const pagoCentavos = parseReaisSeguro(valorPago);
    if (pagoCentavos === null || pagoCentavos < 0n) {
      setErroBaixa("Informe um valor pago válido (ex.: 1023,33).");
      return;
    }
    if (simulacao && pagoCentavos < BigInt(simulacao.total_devido_centavos)) {
      setErroBaixa("Valor pago menor que o total devido calculado para esta data.");
      return;
    }
    setEnviandoBaixa(true);
    setErroBaixa(null);
    try {
      await registrarBaixaApi(baixaAlvo.id, {
        data_pagamento: dataPagamento,
        valor_pago_centavos: pagoCentavos.toString(),
        forma,
        ...(obsBaixa.trim() ? { observacoes: obsBaixa.trim() } : {}),
      });
      notificar("sucesso", "Baixa registrada e repasses previstos gerados.");
      setBaixaAlvo(null);
      setObsBaixa("");
      await carregar();
      aoMudarDados();
    } catch (causa) {
      setErroBaixa(causa instanceof ErroApiCliente ? causa.message : "Erro ao registrar baixa.");
    } finally {
      setEnviandoBaixa(false);
    }
  }

  const pagoCentavosPreview = parseReaisSeguro(valorPago);
  const excedentePreview =
    simulacao &&
    pagoCentavosPreview !== null &&
    pagoCentavosPreview > BigInt(simulacao.total_devido_centavos)
      ? pagoCentavosPreview - BigInt(simulacao.total_devido_centavos)
      : 0n;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div
        className="cartao"
        style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}
      >
        <CampoForm
          rotulo="Competência (AAAA-MM)"
          renderControle={({ id }) => (
            <input
              id={id}
              type="text"
              value={competencia}
              onChange={(e) => setCompetencia(e.target.value)}
              placeholder="2026-11"
            />
          )}
        />
        <CampoForm
          rotulo="Status"
          renderControle={({ id }) => (
            <select
              id={id}
              value={statusFiltro}
              onChange={(e) => setStatusFiltro(e.target.value as StatusCobranca | "")}
            >
              <option value="">Todos</option>
              {STATUS_COBRANCA.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          )}
        />
        {podeEscrever ? (
          <Botao onClick={() => void gerarMes()}>Gerar cobranças do mês</Botao>
        ) : null}
      </div>

      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando cobranças..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : cobrancas.length === 0 ? (
        <EstadoTela
          estado="vazio"
          titulo="Ainda não há cobranças para o filtro selecionado"
          descricao="Gere as cobranças da competência ou ajuste os filtros."
          acao={
            podeEscrever ? (
              <Botao variante="secundario" onClick={() => void gerarMes()}>
                Gerar cobranças
              </Botao>
            ) : undefined
          }
        />
      ) : (
        <TabelaDados
          legenda="Cobranças mensais"
          linhas={cobrancas}
          obterId={(c) => c.id}
          colunas={[
            { chave: "contrato", titulo: "Contrato", renderizar: (c) => c.contrato_codigo },
            { chave: "imovel", titulo: "Imóvel", renderizar: (c) => c.imovel_codigo },
            { chave: "comp", titulo: "Competência", renderizar: (c) => c.competencia },
            {
              chave: "venc",
              titulo: "Vencimento efetivo",
              renderizar: (c) => formatarDataPtBr(c.vencimento_efetivo),
            },
            {
              chave: "nominal",
              titulo: "Valor nominal",
              numerica: true,
              renderizar: (c) => formatarReais(BigInt(c.valor_nominal_centavos)),
            },
            {
              chave: "status",
              titulo: "Status",
              renderizar: (c) => (
                <SeloStatus
                  tom={
                    c.status === "paga"
                      ? "ok"
                      : c.status === "atrasada"
                        ? "erro"
                        : c.status === "cancelada"
                          ? "neutro"
                          : "aviso"
                  }
                  texto={c.status}
                />
              ),
            },
            {
              chave: "acoes",
              titulo: "Ações",
              renderizar: (c) => (
                <div style={{ display: "flex", gap: 8 }}>
                  <Botao
                    variante="secundario"
                    tamanho="sm"
                    onClick={() => void abrirDetalhes(c.id)}
                  >
                    Detalhes
                  </Botao>
                  {podeEscrever && (c.status === "aberta" || c.status === "atrasada") ? (
                    <Botao
                      tamanho="sm"
                      onClick={() => {
                        setDataPagamento(hoje);
                        setBaixaAlvo(c);
                      }}
                    >
                      Dar baixa
                    </Botao>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      )}

      <Drawer
        aberto={baixaAlvo !== null}
        titulo={
          baixaAlvo ? `Baixa: ${baixaAlvo.contrato_codigo} (${baixaAlvo.competencia})` : "Baixa"
        }
        onFechar={() => setBaixaAlvo(null)}
      >
        {baixaAlvo ? (
          <form onSubmit={(e) => void confirmarBaixa(e)} style={{ display: "grid", gap: 12 }}>
            <CampoForm
              rotulo="Data do pagamento"
              obrigatorio
              renderControle={({ id, required }) => (
                <input
                  id={id}
                  type="date"
                  value={dataPagamento}
                  onChange={(e) => setDataPagamento(e.target.value)}
                  required={required}
                />
              )}
            />

            <div className="cartao" style={{ padding: 12 }}>
              <strong style={{ fontSize: 13 }}>Encargos calculados para a data</strong>
              {simulando ? (
                <p style={{ margin: "6px 0 0", fontSize: 13 }}>Calculando encargos...</p>
              ) : simulacao ? (
                <div style={{ marginTop: 6 }}>
                  <div className="fin-resumo-linha">
                    <span>Valor nominal</span>
                    <span className="num">
                      {formatarReais(BigInt(simulacao.valor_nominal_centavos))}
                    </span>
                  </div>
                  <div className="fin-resumo-linha">
                    <span>Dias em atraso</span>
                    <span className="num">{simulacao.dias_atraso} dia(s)</span>
                  </div>
                  <div className="fin-resumo-linha">
                    <span>Multa (2%)</span>
                    <span className="num">{formatarReais(BigInt(simulacao.multa_centavos))}</span>
                  </div>
                  <div className="fin-resumo-linha">
                    <span>Juros (1% a.m.)</span>
                    <span className="num">{formatarReais(BigInt(simulacao.juros_centavos))}</span>
                  </div>
                  <div
                    className="fin-resumo-linha"
                    style={{ fontWeight: 700, borderBottom: "none" }}
                  >
                    <span>Total devido</span>
                    <span className="num">
                      {formatarReais(BigInt(simulacao.total_devido_centavos))}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>

            <CampoForm
              rotulo="Valor pago (R$)"
              obrigatorio
              ajuda="Pagamento acima do devido vira crédito no próximo mês."
              renderControle={({ id, ariaDescribedBy, required }) => (
                <input
                  id={id}
                  aria-describedby={ariaDescribedBy}
                  type="text"
                  value={valorPago}
                  onChange={(e) => setValorPago(e.target.value)}
                  required={required}
                />
              )}
            />

            {excedentePreview > 0n ? (
              <FaixaPendencia
                mensagem={`Pagamento com crédito excedente: ${formatarReais(excedentePreview)} ficará como crédito ao inquilino (não entra no repasse).`}
              />
            ) : null}

            <CampoForm
              rotulo="Forma de pagamento"
              obrigatorio
              renderControle={({ id }) => (
                <select
                  id={id}
                  value={forma}
                  onChange={(e) => setForma(e.target.value as FormaPagamentoBaixa)}
                >
                  {FORMAS_PAGAMENTO_BAIXA.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              )}
            />

            <CampoForm
              rotulo="Observações"
              renderControle={({ id }) => (
                <textarea
                  id={id}
                  rows={2}
                  value={obsBaixa}
                  onChange={(e) => setObsBaixa(e.target.value)}
                />
              )}
            />

            {erroBaixa ? (
              <p role="alert" style={{ color: "var(--danger)", margin: 0, fontSize: 13 }}>
                {erroBaixa}
              </p>
            ) : null}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <Botao type="button" variante="secundario" onClick={() => setBaixaAlvo(null)}>
                Cancelar
              </Botao>
              <Botao type="submit" disabled={enviandoBaixa || simulando}>
                Confirmar baixa
              </Botao>
            </div>
          </form>
        ) : null}
      </Drawer>

      <Drawer
        aberto={detalheCobranca !== null}
        titulo={
          detalheCobranca
            ? `Cobrança ${detalheCobranca.contrato_codigo} · ${detalheCobranca.competencia}`
            : "Detalhes da cobrança"
        }
        onFechar={() => setDetalheCobranca(null)}
      >
        {detalheCobranca ? (
          <div style={{ display: "grid", gap: 16 }}>
            <div>
              <strong style={{ fontSize: 13 }}>Itens da cobrança</strong>
              <ul className="fin-sim-lista">
                {detalheCobranca.itens.map((it) => (
                  <li key={it.id}>
                    {it.descricao} ({it.tipo}): {formatarReais(BigInt(it.valor_centavos))}
                  </li>
                ))}
              </ul>
            </div>

            {podeEscrever &&
            (detalheCobranca.status === "aberta" || detalheCobranca.status === "atrasada") ? (
              <form
                onSubmit={(e) => void enviarRubrica(e)}
                className="cartao"
                style={{ padding: 12, display: "grid", gap: 10 }}
              >
                <strong style={{ fontSize: 13 }}>Adicionar rubrica</strong>
                <CampoForm
                  rotulo="Tipo"
                  renderControle={({ id }) => (
                    <select
                      id={id}
                      value={rubricaTipo}
                      onChange={(e) => setRubricaTipo(e.target.value as TipoItemCobranca)}
                    >
                      {TIPOS_ITEM_COBRANCA.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  )}
                />
                <CampoForm
                  rotulo="Descrição"
                  obrigatorio
                  renderControle={({ id, required }) => (
                    <input
                      id={id}
                      type="text"
                      value={rubricaDesc}
                      onChange={(e) => setRubricaDesc(e.target.value)}
                      required={required}
                    />
                  )}
                />
                <CampoForm
                  rotulo="Valor (R$)"
                  obrigatorio
                  renderControle={({ id, required }) => (
                    <input
                      id={id}
                      type="text"
                      value={rubricaValor}
                      onChange={(e) => setRubricaValor(e.target.value)}
                      required={required}
                    />
                  )}
                />
                <Botao type="submit" tamanho="sm">
                  Incluir rubrica
                </Botao>
              </form>
            ) : null}

            <div>
              <strong style={{ fontSize: 13 }}>Baixas e estornos</strong>
              {detalheCobranca.baixas.length === 0 ? (
                <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--muted)" }}>
                  Nenhuma baixa registrada para esta cobrança.
                </p>
              ) : (
                <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
                  {detalheCobranca.baixas.map((b) => (
                    <div key={b.id} className="cartao" style={{ padding: 10, fontSize: 13 }}>
                      <div>
                        Pago em {formatarDataPtBr(b.data_pagamento)} ({b.forma}):{" "}
                        <strong>{formatarReais(BigInt(b.valor_pago_centavos))}</strong>
                      </div>
                      {b.estornado ? (
                        <div style={{ color: "var(--danger)", marginTop: 4 }}>
                          Estornada: {b.motivo_estorno}
                        </div>
                      ) : podeEscrever ? (
                        <div style={{ marginTop: 6 }}>
                          {estornoBaixaId === b.id ? (
                            <form
                              onSubmit={(e) => void confirmarEstorno(e)}
                              style={{ display: "grid", gap: 8 }}
                            >
                              <CampoForm
                                rotulo="Motivo do estorno"
                                obrigatorio
                                renderControle={({ id, required }) => (
                                  <input
                                    id={id}
                                    type="text"
                                    value={motivoEstorno}
                                    onChange={(e) => setMotivoEstorno(e.target.value)}
                                    required={required}
                                  />
                                )}
                              />
                              <div style={{ display: "flex", gap: 8 }}>
                                <Botao type="submit" variante="perigo" tamanho="sm">
                                  Confirmar estorno
                                </Botao>
                                <Botao
                                  type="button"
                                  variante="secundario"
                                  tamanho="sm"
                                  onClick={() => setEstornoBaixaId(null)}
                                >
                                  Cancelar
                                </Botao>
                              </div>
                            </form>
                          ) : (
                            <Botao
                              variante="perigo"
                              tamanho="sm"
                              onClick={() => {
                                setEstornoBaixaId(b.id);
                                setMotivoEstorno("");
                              }}
                            >
                              Estornar baixa
                            </Botao>
                          )}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
