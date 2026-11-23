import {
  dataHojeSaoPaulo,
  ESTADOS_ITEM_VISTORIA,
  type EstadoItemVistoria,
  TIPOS_VISTORIA,
  type TipoVistoria,
} from "@pinciara/shared";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import { type ImovelDto, listarImoveisApi } from "../../cadastros/cadastrosApi.js";
import { formatarDataPtBr } from "../../design/formatadores.js";
import {
  Botao,
  CampoForm,
  Drawer,
  EstadoTela,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../../design/index.js";
import {
  adicionarItemVistoriaApi,
  buscarVistoriaApi,
  type ComparacaoVistoriasDto,
  compararVistoriasApi,
  contagemDiasPara,
  contestarVistoriaApi,
  criarVistoriaApi,
  emitirVistoriaApi,
  listarVistoriasApi,
  type VistoriaDto,
} from "../operacoesApi.js";

function textoContagemContestacao(v: VistoriaDto): string {
  if (v.estado !== "emitida" || !v.prazo_contestacao_ate) {
    return "-";
  }
  const dias = contagemDiasPara(v.prazo_contestacao_ate);
  if (dias === null) {
    return "-";
  }
  if (dias < 0) {
    return "Prazo encerrado";
  }
  return `${dias} dia(s) restante(s) para contestar`;
}

export function VistoriasTab({ podeEscrever }: { podeEscrever: boolean }) {
  const { notificar } = useToast();
  const [lista, setLista] = useState<VistoriaDto[]>([]);
  const [imoveis, setImoveis] = useState<ImovelDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [drawerNova, setDrawerNova] = useState(false);
  const [imovelId, setImovelId] = useState("");
  const [contratoId, setContratoId] = useState("");
  const [tipo, setTipo] = useState<TipoVistoria>("entrada");
  const [dataVist, setDataVist] = useState(dataHojeSaoPaulo());

  const [detalhe, setDetalhe] = useState<VistoriaDto | null>(null);
  const [comodo, setComodo] = useState("");
  const [itemNome, setItemNome] = useState("");
  const [estadoItem, setEstadoItem] = useState<EstadoItemVistoria>("bom");
  const [textoContestacao, setTextoContestacao] = useState("");

  const [entId, setEntId] = useState("");
  const [saiId, setSaiId] = useState("");
  const [comparacao, setComparacao] = useState<ComparacaoVistoriasDto | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [vRes, imvRes] = await Promise.all([
        listarVistoriasApi(),
        listarImoveisApi({ limite: 100 }).catch(() => ({ dados: [] as ImovelDto[] })),
      ]);
      setLista(vRes.dados);
      setImoveis(imvRes.dados);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar vistorias.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function criarVistoria(e: FormEvent) {
    e.preventDefault();
    if (!imovelId) {
      return;
    }
    try {
      await criarVistoriaApi({
        imovel_id: Number.parseInt(imovelId, 10),
        contrato_id: contratoId ? Number.parseInt(contratoId, 10) : null,
        tipo,
        data: dataVist,
      });
      notificar("sucesso", "Vistoria criada.");
      setDrawerNova(false);
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao criar vistoria.",
      );
    }
  }

  async function adicionarItem(e: FormEvent) {
    e.preventDefault();
    if (!detalhe || !comodo.trim() || !itemNome.trim()) {
      return;
    }
    try {
      const atualizada = await adicionarItemVistoriaApi(detalhe.id, {
        comodo: comodo.trim(),
        item: itemNome.trim(),
        estado: estadoItem,
      });
      setDetalhe(atualizada);
      setComodo("");
      setItemNome("");
      notificar("sucesso", "Item adicionado à vistoria.");
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao adicionar item.",
      );
    }
  }

  async function emitir() {
    if (!detalhe) {
      return;
    }
    try {
      const atualizada = await emitirVistoriaApi(detalhe.id);
      setDetalhe(atualizada);
      notificar("sucesso", "Laudo emitido (prazo de contestação de 5 dias aberto).");
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao emitir laudo.");
    }
  }

  async function contestar(e: FormEvent) {
    e.preventDefault();
    if (!detalhe || textoContestacao.trim().length < 3) {
      return;
    }
    try {
      const atualizada = await contestarVistoriaApi(detalhe.id, textoContestacao.trim());
      setDetalhe(atualizada);
      setTextoContestacao("");
      notificar("sucesso", "Contestação registrada.");
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao contestar.");
    }
  }

  async function comparar() {
    if (!entId || !saiId) {
      return;
    }
    try {
      const res = await compararVistoriasApi(
        Number.parseInt(entId, 10),
        Number.parseInt(saiId, 10),
      );
      setComparacao(res);
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao comparar vistorias.",
      );
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        {podeEscrever ? <Botao onClick={() => setDrawerNova(true)}>Nova vistoria</Botao> : null}
      </div>

      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando vistorias..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : lista.length === 0 ? (
        <EstadoTela
          estado="vazio"
          titulo="Ainda não há vistorias cadastradas"
          descricao="Crie uma vistoria para registrar itens por cômodo."
          acao={
            podeEscrever ? (
              <Botao variante="secundario" onClick={() => setDrawerNova(true)}>
                Cadastrar vistoria
              </Botao>
            ) : undefined
          }
        />
      ) : (
        <>
          <TabelaDados
            legenda="Vistorias cadastradas"
            linhas={lista}
            obterId={(v) => v.id}
            colunas={[
              { chave: "cod", titulo: "Código", renderizar: (v) => v.codigo },
              { chave: "imv", titulo: "Imóvel", renderizar: (v) => v.imovel_codigo },
              { chave: "tipo", titulo: "Tipo", renderizar: (v) => v.tipo },
              { chave: "data", titulo: "Data", renderizar: (v) => formatarDataPtBr(v.data) },
              {
                chave: "contagem",
                titulo: "Contestação (5 dias)",
                renderizar: (v) => textoContagemContestacao(v),
              },
              {
                chave: "st",
                titulo: "Estado",
                renderizar: (v) => (
                  <SeloStatus
                    tom={
                      v.estado === "encerrada" ? "ok" : v.estado === "contestada" ? "erro" : "aviso"
                    }
                    texto={v.estado}
                  />
                ),
              },
              {
                chave: "acoes",
                titulo: "Ações",
                renderizar: (v) => (
                  <Botao
                    tamanho="sm"
                    variante="secundario"
                    onClick={() =>
                      void buscarVistoriaApi(v.id)
                        .then(setDetalhe)
                        .catch(() => notificar("erro", "Erro ao abrir vistoria."))
                    }
                  >
                    Abrir
                  </Botao>
                ),
              },
            ]}
          />

          <section className="cartao" style={{ display: "grid", gap: 12 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>Comparar vistoria de entrada e saída</h3>
            <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
              <CampoForm
                rotulo="Vistoria de entrada"
                renderControle={({ id }) => (
                  <select id={id} value={entId} onChange={(e) => setEntId(e.target.value)}>
                    <option value="">Selecione...</option>
                    {lista.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.codigo} ({v.tipo})
                      </option>
                    ))}
                  </select>
                )}
              />
              <CampoForm
                rotulo="Vistoria de saída"
                renderControle={({ id }) => (
                  <select id={id} value={saiId} onChange={(e) => setSaiId(e.target.value)}>
                    <option value="">Selecione...</option>
                    {lista.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.codigo} ({v.tipo})
                      </option>
                    ))}
                  </select>
                )}
              />
              <Botao variante="secundario" onClick={() => void comparar()}>
                Comparar vistorias
              </Botao>
            </div>

            {comparacao ? (
              <div style={{ fontSize: 13 }}>
                <strong>Degradações ({comparacao.degradacoes.length}):</strong>
                {comparacao.degradacoes.length === 0 ? (
                  <span> nenhuma detectada.</span>
                ) : (
                  <ul style={{ margin: "6px 0 0", paddingInlineStart: 18 }}>
                    {comparacao.degradacoes.map((d) => (
                      <li key={`${d.comodo}-${d.item}`}>
                        {d.comodo} / {d.item}: {d.estado_entrada} -&gt; {d.estado_saida}{" "}
                        {d.observacao_saida ? `(${d.observacao_saida})` : ""}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </section>
        </>
      )}

      <Drawer aberto={drawerNova} titulo="Nova vistoria" onFechar={() => setDrawerNova(false)}>
        <form onSubmit={(e) => void criarVistoria(e)} style={{ display: "grid", gap: 12 }}>
          <CampoForm
            rotulo="Imóvel"
            obrigatorio
            renderControle={({ id, required }) => (
              <select
                id={id}
                value={imovelId}
                onChange={(e) => setImovelId(e.target.value)}
                required={required}
              >
                <option value="">Selecione...</option>
                {imoveis.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.codigo} · {i.logradouro}, {i.numero}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Tipo"
            renderControle={({ id }) => (
              <select
                id={id}
                value={tipo}
                onChange={(e) => setTipo(e.target.value as TipoVistoria)}
              >
                {TIPOS_VISTORIA.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Contrato ID (obrigatório para entrada/saída)"
            renderControle={({ id }) => (
              <input
                id={id}
                type="number"
                value={contratoId}
                onChange={(e) => setContratoId(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="Data"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="date"
                value={dataVist}
                onChange={(e) => setDataVist(e.target.value)}
                required={required}
              />
            )}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setDrawerNova(false)}>
              Cancelar
            </Botao>
            <Botao type="submit">Criar vistoria</Botao>
          </div>
        </form>
      </Drawer>

      <Drawer
        aberto={detalhe !== null}
        titulo={detalhe ? `Vistoria ${detalhe.codigo} (${detalhe.estado})` : "Vistoria"}
        onFechar={() => setDetalhe(null)}
      >
        {detalhe ? (
          <div style={{ display: "grid", gap: 14 }}>
            <div style={{ fontSize: 13 }}>{textoContagemContestacao(detalhe)}</div>
            <ul style={{ margin: 0, paddingInlineStart: 18, fontSize: 13 }}>
              {detalhe.itens.map((it) => (
                <li key={it.id}>
                  {it.comodo} / {it.item}: <strong>{it.estado}</strong>
                </li>
              ))}
            </ul>

            {podeEscrever && detalhe.estado === "rascunho" ? (
              <>
                <form
                  onSubmit={(e) => void adicionarItem(e)}
                  className="cartao"
                  style={{ padding: 12, display: "grid", gap: 8 }}
                >
                  <CampoForm
                    rotulo="Cômodo"
                    obrigatorio
                    renderControle={({ id, required }) => (
                      <input
                        id={id}
                        type="text"
                        value={comodo}
                        onChange={(e) => setComodo(e.target.value)}
                        required={required}
                      />
                    )}
                  />
                  <CampoForm
                    rotulo="Item"
                    obrigatorio
                    renderControle={({ id, required }) => (
                      <input
                        id={id}
                        type="text"
                        value={itemNome}
                        onChange={(e) => setItemNome(e.target.value)}
                        required={required}
                      />
                    )}
                  />
                  <CampoForm
                    rotulo="Estado"
                    renderControle={({ id }) => (
                      <select
                        id={id}
                        value={estadoItem}
                        onChange={(e) => setEstadoItem(e.target.value as EstadoItemVistoria)}
                      >
                        {ESTADOS_ITEM_VISTORIA.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    )}
                  />
                  <Botao type="submit" tamanho="sm" variante="secundario">
                    Adicionar item
                  </Botao>
                </form>
                <Botao onClick={() => void emitir()}>Emitir laudo</Botao>
              </>
            ) : null}

            {podeEscrever && detalhe.estado === "emitida" ? (
              <form
                onSubmit={(e) => void contestar(e)}
                className="cartao"
                style={{ padding: 12, display: "grid", gap: 8 }}
              >
                <CampoForm
                  rotulo="Texto da contestação"
                  obrigatorio
                  renderControle={({ id, required }) => (
                    <textarea
                      id={id}
                      rows={3}
                      value={textoContestacao}
                      onChange={(e) => setTextoContestacao(e.target.value)}
                      required={required}
                    />
                  )}
                />
                <Botao type="submit" variante="perigo" tamanho="sm">
                  Registrar contestação
                </Botao>
              </form>
            ) : null}
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
