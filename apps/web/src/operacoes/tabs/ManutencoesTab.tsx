import {
  converterReaisParaCentavos,
  formatarReais,
  PRIORIDADES_MANUTENCAO,
  type PrioridadeManutencao,
  RESPONSAVEIS_CUSTO_MANUTENCAO,
  type ResponsavelCustoManutencao,
} from "@pinciara/shared";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import {
  type ImovelDto,
  listarImoveisApi,
  listarPessoasApi,
  type PessoaDto,
} from "../../cadastros/cadastrosApi.js";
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
  adicionarOrcamentoApi,
  aprovarManutencaoApi,
  buscarManutencaoApi,
  concluirManutencaoApi,
  criarManutencaoApi,
  iniciarManutencaoApi,
  listarManutencoesApi,
  type ManutencaoDto,
} from "../operacoesApi.js";

export function ManutencoesTab({ podeEscrever }: { podeEscrever: boolean }) {
  const { notificar } = useToast();
  const [lista, setLista] = useState<ManutencaoDto[]>([]);
  const [imoveis, setImoveis] = useState<ImovelDto[]>([]);
  const [fornecedores, setFornecedores] = useState<PessoaDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [drawerNova, setDrawerNova] = useState(false);
  const [imovelId, setImovelId] = useState("");
  const [categoria, setCategoria] = useState("hidraulica");
  const [descricao, setDescricao] = useState("");
  const [prioridade, setPrioridade] = useState<PrioridadeManutencao>("media");
  const [respCusto, setRespCusto] = useState<ResponsavelCustoManutencao>("proprietario");

  const [detalhe, setDetalhe] = useState<ManutencaoDto | null>(null);
  const [fornId, setFornId] = useState("");
  const [orcValor, setOrcValor] = useState("0,00");
  const [justAprov, setJustAprov] = useState("");

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [mRes, imvRes, pRes] = await Promise.all([
        listarManutencoesApi(),
        listarImoveisApi({ limite: 100 }).catch(() => ({ dados: [] as ImovelDto[] })),
        listarPessoasApi({ limite: 100 }).catch(() => ({ dados: [] as PessoaDto[] })),
      ]);
      setLista(mRes.dados);
      setImoveis(imvRes.dados);
      setFornecedores(pRes.dados);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar manutenções.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function criarChamado(e: FormEvent) {
    e.preventDefault();
    if (!imovelId || descricao.trim().length < 3) {
      return;
    }
    try {
      await criarManutencaoApi({
        imovel_id: Number.parseInt(imovelId, 10),
        categoria,
        descricao: descricao.trim(),
        prioridade,
        responsavel_custo: respCusto,
      });
      notificar("sucesso", "Chamado de manutenção criado.");
      setDrawerNova(false);
      setDescricao("");
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao criar chamado.");
    }
  }

  async function abrirDetalhe(id: number) {
    try {
      const m = await buscarManutencaoApi(id);
      setDetalhe(m);
      setJustAprov("");
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao abrir chamado.");
    }
  }

  async function enviarOrcamento(e: FormEvent) {
    e.preventDefault();
    if (!detalhe || !fornId) {
      return;
    }
    try {
      const centavos = converterReaisParaCentavos(orcValor);
      const atualizado = await adicionarOrcamentoApi(detalhe.id, {
        fornecedor_pessoa_id: Number.parseInt(fornId, 10),
        valor_centavos: centavos.toString(),
      });
      setDetalhe(atualizado);
      setOrcValor("0,00");
      notificar("sucesso", "Orçamento registrado.");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao adicionar orçamento.",
      );
    }
  }

  async function aprovar(e: FormEvent) {
    e.preventDefault();
    if (!detalhe || justAprov.trim().length < 3) {
      notificar("erro", "Justificativa do proprietário deve ter ao menos 3 caracteres.");
      return;
    }
    try {
      const atualizado = await aprovarManutencaoApi(detalhe.id, justAprov.trim());
      setDetalhe(atualizado);
      setJustAprov("");
      notificar("sucesso", "Orçamento aprovado pelo proprietário.");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao aprovar orçamento.",
      );
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        {podeEscrever ? <Botao onClick={() => setDrawerNova(true)}>Novo chamado</Botao> : null}
      </div>

      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando chamados de manutenção..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : lista.length === 0 ? (
        <EstadoTela
          estado="vazio"
          titulo="Nenhum chamado de manutenção"
          descricao="Abra um chamado vinculado a um imóvel."
        />
      ) : (
        <TabelaDados
          legenda="Chamados de manutenção"
          linhas={lista}
          obterId={(m) => m.id}
          colunas={[
            { chave: "cod", titulo: "Código", renderizar: (m) => m.codigo },
            { chave: "imv", titulo: "Imóvel", renderizar: (m) => m.imovel_codigo },
            { chave: "cat", titulo: "Categoria", renderizar: (m) => m.categoria },
            { chave: "desc", titulo: "Descrição", renderizar: (m) => m.descricao },
            {
              chave: "teto",
              titulo: "Teto auto",
              numerica: true,
              renderizar: (m) => formatarReais(BigInt(m.teto_aplicado_centavos)),
            },
            {
              chave: "rec",
              titulo: "Alerta",
              renderizar: (m) =>
                m.recorrente ? <SeloStatus tom="aviso" texto="Recorrente" /> : "-",
            },
            {
              chave: "st",
              titulo: "Estado",
              renderizar: (m) => (
                <SeloStatus
                  tom={
                    m.estado === "concluida"
                      ? "ok"
                      : m.estado === "aguardando_aprovacao"
                        ? "erro"
                        : m.estado === "cancelada"
                          ? "neutro"
                          : "aviso"
                  }
                  texto={m.estado}
                />
              ),
            },
            {
              chave: "acoes",
              titulo: "Ações",
              renderizar: (m) => (
                <Botao tamanho="sm" variante="secundario" onClick={() => void abrirDetalhe(m.id)}>
                  Gerenciar
                </Botao>
              ),
            },
          ]}
        />
      )}

      <Drawer
        aberto={drawerNova}
        titulo="Novo chamado de manutenção"
        onFechar={() => setDrawerNova(false)}
      >
        <form onSubmit={(e) => void criarChamado(e)} style={{ display: "grid", gap: 12 }}>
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
            rotulo="Categoria"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Descrição"
            obrigatorio
            renderControle={({ id, required }) => (
              <textarea
                id={id}
                rows={3}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Prioridade"
            renderControle={({ id }) => (
              <select
                id={id}
                value={prioridade}
                onChange={(e) => setPrioridade(e.target.value as PrioridadeManutencao)}
              >
                {PRIORIDADES_MANUTENCAO.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Quem paga"
            renderControle={({ id }) => (
              <select
                id={id}
                value={respCusto}
                onChange={(e) => setRespCusto(e.target.value as ResponsavelCustoManutencao)}
              >
                {RESPONSAVEIS_CUSTO_MANUTENCAO.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            )}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setDrawerNova(false)}>
              Cancelar
            </Botao>
            <Botao type="submit">Criar chamado</Botao>
          </div>
        </form>
      </Drawer>

      <Drawer
        aberto={detalhe !== null}
        titulo={detalhe ? `Chamado ${detalhe.codigo} (${detalhe.estado})` : "Manutenção"}
        onFechar={() => setDetalhe(null)}
      >
        {detalhe ? (
          <div style={{ display: "grid", gap: 14 }}>
            <div style={{ fontSize: 13 }}>
              Teto automático:{" "}
              <strong>{formatarReais(BigInt(detalhe.teto_aplicado_centavos ?? "0"))}</strong>
            </div>

            {detalhe.estado === "aguardando_aprovacao" ? (
              <FaixaPendencia
                mensagem={`Orçamento acima do teto (${formatarReais(BigInt(detalhe.teto_aplicado_centavos ?? "0"))}): bloqueado aguardando aprovação do proprietário com justificativa.`}
              />
            ) : null}

            <div>
              <strong style={{ fontSize: 13 }}>Orçamentos</strong>
              {(detalhe.orcamentos ?? []).length === 0 ? (
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--muted)" }}>
                  Nenhum orçamento lançado.
                </p>
              ) : (
                <ul style={{ margin: "6px 0 0", paddingInlineStart: 18, fontSize: 13 }}>
                  {(detalhe.orcamentos ?? []).map((o) => (
                    <li key={o.id}>
                      {o.fornecedor_nome} · {formatarReais(BigInt(o.valor_centavos))} (
                      {o.aprovado ? `aprovado (${o.aprovado_por})` : "aguardando aprovação"})
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {podeEscrever && detalhe.estado === "aguardando_aprovacao" ? (
              <form
                onSubmit={(e) => void aprovar(e)}
                className="cartao"
                style={{ padding: 12, display: "grid", gap: 10 }}
              >
                <CampoForm
                  rotulo="Justificativa do proprietário"
                  obrigatorio
                  renderControle={({ id, required }) => (
                    <input
                      id={id}
                      type="text"
                      value={justAprov}
                      onChange={(e) => setJustAprov(e.target.value)}
                      required={required}
                    />
                  )}
                />
                <Botao type="submit" tamanho="sm">
                  Aprovar orçamento
                </Botao>
              </form>
            ) : null}

            {podeEscrever &&
            (detalhe.estado === "aberta" || detalhe.estado === "aguardando_aprovacao") ? (
              <form
                onSubmit={(e) => void enviarOrcamento(e)}
                className="cartao"
                style={{ padding: 12, display: "grid", gap: 10 }}
              >
                <strong style={{ fontSize: 13 }}>Lançar orçamento</strong>
                <CampoForm
                  rotulo="Fornecedor / Prestador"
                  obrigatorio
                  renderControle={({ id, required }) => (
                    <select
                      id={id}
                      value={fornId}
                      onChange={(e) => setFornId(e.target.value)}
                      required={required}
                    >
                      <option value="">Selecione...</option>
                      {fornecedores.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.codigo} · {f.nome}
                        </option>
                      ))}
                    </select>
                  )}
                />
                <CampoForm
                  rotulo="Valor (R$)"
                  obrigatorio
                  renderControle={({ id, required }) => (
                    <input
                      id={id}
                      type="text"
                      value={orcValor}
                      onChange={(e) => setOrcValor(e.target.value)}
                      required={required}
                    />
                  )}
                />
                <Botao type="submit" tamanho="sm" variante="secundario">
                  Adicionar orçamento
                </Botao>
              </form>
            ) : null}

            {podeEscrever && detalhe.estado === "aprovada" ? (
              <Botao
                onClick={() =>
                  void iniciarManutencaoApi(detalhe.id)
                    .then((m) => {
                      setDetalhe(m);
                      void carregar();
                    })
                    .catch(() => notificar("erro", "Erro ao iniciar manutenção."))
                }
              >
                Iniciar execução
              </Botao>
            ) : null}

            {podeEscrever && detalhe.estado === "em_execucao" ? (
              <Botao
                onClick={() =>
                  void concluirManutencaoApi(detalhe.id)
                    .then((m) => {
                      setDetalhe(m);
                      void carregar();
                    })
                    .catch(() => notificar("erro", "Erro ao concluir manutenção."))
                }
              >
                Concluir manutenção
              </Botao>
            ) : null}
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
