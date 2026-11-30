import {
  CriarPlacaSchema,
  type EstadoPlaca,
  MATERIAIS_PLACA,
  type MaterialPlaca,
  PRETENSOES_PLACA,
  type PretensaoPlaca,
  SalvarMinimosPlacasSchema,
} from "@pinciara/shared";
import { History, Plus, RefreshCw } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente, type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";
import { type ImovelDto, listarImoveisApi } from "../cadastros/cadastrosApi.js";
import { formatarDataHoraPtBr } from "../design/formatadores.js";
import {
  BarraAbas,
  Botao,
  CampoForm,
  type CardKanbanDnd,
  type ColunaKanbanDnd,
  ConfirmacaoDialog,
  Drawer,
  EstadoTela,
  FaixaPendencia,
  FormSecao,
  KanbanDnd,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../design/index.js";
import {
  apagarMinimoPlacaApi,
  apagarPlacaApi,
  atualizarPlacaApi,
  criarFaltantesPlacasApi,
  criarPlacaApi,
  listarMinimosPlacasApi,
  listarMovimentosPlacaApi,
  listarPlacasApi,
  moverPlacaApi,
  obterQuadroPlacasApi,
  type PlacaDto,
  type PlacaMinimoQuadroDto,
  type PlacaMovimentoDto,
  type QuadroPlacasDto,
  salvarMinimosPlacasApi,
} from "./placasApi.js";

interface CardPlacaDnd extends CardKanbanDnd {
  placa?: PlacaDto;
}

const ABAS_PLACAS = [
  { id: "quadro", rotulo: "Quadro de placas" },
  { id: "lista", rotulo: "Lista de placas" },
  { id: "minimos", rotulo: "Mínimos" },
] as const;

export function PlacasPage({
  sessao,
  ocultaCabecalho = false,
}: {
  sessao: RespostaSessao;
  ocultaCabecalho?: boolean;
}) {
  const { notificar } = useToast();
  const podeEscrever = temPermissaoSessao(sessao, "placas", "escrever");
  const podeGerenciar = temPermissaoSessao(sessao, "placas", "gerenciar");

  const [aba, setAba] = useState<"quadro" | "lista" | "minimos">("quadro");
  const [quadro, setQuadro] = useState<QuadroPlacasDto | null>(null);
  const [lista, setLista] = useState<PlacaDto[]>([]);
  const [minimos, setMinimos] = useState<PlacaMinimoQuadroDto[]>([]);
  const [imoveis, setImoveis] = useState<ImovelDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [avisoConflito, setAvisoConflito] = useState<string | null>(null);

  const [drawerForm, setDrawerForm] = useState(false);
  const [editando, setEditando] = useState<PlacaDto | null>(null);
  const [alturaCm, setAlturaCm] = useState("100");
  const [comprimentoCm, setComprimentoCm] = useState("200");
  const [material, setMaterial] = useState<MaterialPlaca>("lona");
  const [pretensao, setPretensao] = useState<PretensaoPlaca>("compre");
  const [estadoInicial, setEstadoInicial] = useState<EstadoPlaca>("estoque");
  const [imovelInicialId, setImovelInicialId] = useState("");
  const [observacoes, setObservacoes] = useState("");

  const [moverParaUtilizada, setMoverParaUtilizada] = useState<PlacaDto | null>(null);
  const [imovelDestinoId, setImovelDestinoId] = useState("");
  const [obsMovimento, setObsMovimento] = useState("");

  const [historicoPlaca, setHistoricoPlaca] = useState<PlacaDto | null>(null);
  const [movimentos, setMovimentos] = useState<PlacaMovimentoDto[]>([]);
  const [excluirPlaca, setExcluirPlaca] = useState<PlacaDto | null>(null);

  const [excluirMinimo, setExcluirMinimo] = useState<PlacaMinimoQuadroDto | null>(null);
  const [novoMinMaterial, setNovoMinMaterial] = useState<MaterialPlaca>("lona");
  const [novoMinPretensao, setNovoMinPretensao] = useState<PretensaoPlaca>("ambos");
  const [novoMinAlt, setNovoMinAlt] = useState("100");
  const [novoMinComp, setNovoMinComp] = useState("200");
  const [novoMinQtd, setNovoMinQtd] = useState("5");

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [q, l, m, ims] = await Promise.all([
        obterQuadroPlacasApi(),
        listarPlacasApi({}),
        listarMinimosPlacasApi(),
        listarImoveisApi({ limite: 100 }).catch(() => ({ dados: [] as ImovelDto[] })),
      ]);
      setQuadro(q);
      setLista(l.dados ?? []);
      setMinimos(m);
      setImoveis(ims.dados ?? []);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar placas.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  function abrirNova(estadoPadrao: EstadoPlaca = "estoque"): void {
    setEditando(null);
    setAlturaCm("100");
    setComprimentoCm("200");
    setMaterial("lona");
    setPretensao("compre");
    setEstadoInicial(estadoPadrao);
    setImovelInicialId(estadoPadrao === "utilizada" && imoveis[0] ? String(imoveis[0].id) : "");
    setObservacoes("");
    setDrawerForm(true);
  }

  function abrirEditar(p: PlacaDto): void {
    setEditando(p);
    setAlturaCm(String(p.altura_cm));
    setComprimentoCm(String(p.comprimento_cm));
    setMaterial(p.material);
    setPretensao(p.pretensao);
    setObservacoes(p.observacoes ?? "");
    setDrawerForm(true);
  }

  async function salvarPlaca(evento: FormEvent): Promise<void> {
    evento.preventDefault();
    const alt = Number.parseInt(alturaCm, 10);
    const comp = Number.parseInt(comprimentoCm, 10);
    try {
      if (editando) {
        await atualizarPlacaApi(editando.id, {
          versao: editando.versao,
          altura_cm: alt,
          comprimento_cm: comp,
          material,
          pretensao,
          observacoes: observacoes.trim() || null,
        });
        notificar("sucesso", `Placa ${editando.codigo} atualizada.`);
      } else {
        const imId = Number.parseInt(imovelInicialId, 10);
        const parsed = CriarPlacaSchema.safeParse({
          altura_cm: alt,
          comprimento_cm: comp,
          material,
          pretensao,
          estado_inicial: estadoInicial,
          imovel_id:
            estadoInicial === "utilizada"
              ? Number.isInteger(imId) && imId > 0
                ? imId
                : null
              : null,
          observacoes: observacoes.trim() || null,
        });
        if (!parsed.success) {
          notificar("erro", parsed.error.issues[0]?.message ?? "Dados inválidos.");
          return;
        }
        const criada = await criarPlacaApi(parsed.data);
        notificar("sucesso", `Placa ${criada.codigo} cadastrada.`);
      }
      setDrawerForm(false);
      await carregar();
    } catch (causa) {
      if (causa instanceof ErroApiCliente && causa.status === 409) {
        setAvisoConflito(causa.message);
        await carregar();
      } else {
        notificar(
          "erro",
          causa instanceof ErroApiCliente ? causa.message : "Erro ao salvar placa.",
        );
      }
    }
  }

  async function executarMovimento(
    placa: PlacaDto,
    paraEstado: EstadoPlaca,
    imovelId: number | null,
    observacao?: string,
  ): Promise<void> {
    setAvisoConflito(null);
    try {
      await moverPlacaApi(placa.id, {
        paraEstado,
        versao: placa.versao,
        imovelId,
        observacao: observacao?.trim() || null,
      });
      notificar("sucesso", `Placa ${placa.codigo} movida para ${paraEstado}.`);
      await carregar();
    } catch (causa) {
      if (causa instanceof ErroApiCliente && causa.status === 409) {
        setAvisoConflito(causa.message);
        notificar("erro", causa.message);
        await carregar();
      } else {
        notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao mover placa.");
      }
    }
  }

  function aoMoverCard(cardId: string | number, paraColuna: string): void {
    const todas = [
      ...(quadro?.colunas.estoque ?? []),
      ...(quadro?.colunas.a_fazer ?? []),
      ...(quadro?.colunas.utilizadas ?? []),
      ...(quadro?.colunas.manutencao ?? []),
    ];
    const placa = todas.find((p) => String(p.id) === String(cardId));
    if (!placa) {
      return;
    }
    const estadoAlvo: EstadoPlaca =
      paraColuna === "utilizadas" ? "utilizada" : (paraColuna as EstadoPlaca);

    if (estadoAlvo === "utilizada") {
      setMoverParaUtilizada(placa);
      setImovelDestinoId(imoveis[0] ? String(imoveis[0].id) : "");
      setObsMovimento("");
      return;
    }
    void executarMovimento(placa, estadoAlvo, null);
  }

  async function abrirHistorico(p: PlacaDto): Promise<void> {
    setHistoricoPlaca(p);
    try {
      setMovimentos(await listarMovimentosPlacaApi(p.id));
    } catch (causa) {
      setMovimentos([]);
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar histórico da placa.",
      );
    }
  }

  async function criarFaltantes(): Promise<void> {
    try {
      const res = await criarFaltantesPlacasApi();
      notificar("sucesso", `${res.total} placa(s) criada(s) na fila A fazer.`);
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao criar faltantes.",
      );
    }
  }

  async function salvarMinimos(): Promise<void> {
    const parsed = SalvarMinimosPlacasSchema.safeParse({
      itens: minimos.map((m) => ({
        material: m.material,
        altura_cm: m.altura_cm,
        comprimento_cm: m.comprimento_cm,
        pretensao: m.pretensao ?? "ambos",
        quantidade_minima: m.quantidade_minima,
      })),
    });
    if (!parsed.success) {
      notificar("erro", parsed.error.issues[0]?.message ?? "Configuração inválida.");
      return;
    }
    try {
      await salvarMinimosPlacasApi(parsed.data.itens);
      notificar("sucesso", "Mínimos atualizados.");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao salvar mínimos.",
      );
    }
  }

  function adicionarRegraMinimo(): void {
    const alt = Number.parseInt(novoMinAlt, 10);
    const comp = Number.parseInt(novoMinComp, 10);
    const qtd = Number.parseInt(novoMinQtd, 10);
    if (!Number.isInteger(alt) || !Number.isInteger(comp) || !Number.isInteger(qtd)) {
      return;
    }
    setMinimos((prev) => [
      ...prev.filter(
        (m) =>
          !(
            m.material === novoMinMaterial &&
            m.altura_cm === alt &&
            m.comprimento_cm === comp &&
            (m.pretensao ?? "ambos") === novoMinPretensao
          ),
      ),
      {
        material: novoMinMaterial,
        altura_cm: alt,
        comprimento_cm: comp,
        pretensao: novoMinPretensao,
        quantidade_minima: qtd,
        atualizado_em: new Date().toISOString(),
      },
    ]);
  }

  // Editar só preenche o formulário; mudar as dimensões cria outra regra, então exclua a antiga.
  function editarMinimo(m: PlacaMinimoQuadroDto): void {
    setNovoMinMaterial(m.material);
    setNovoMinPretensao(m.pretensao ?? "ambos");
    setNovoMinAlt(String(m.altura_cm));
    setNovoMinComp(String(m.comprimento_cm));
    setNovoMinQtd(String(m.quantidade_minima));
  }

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Carregando placas e estoque..." />;
  }
  if (erro || !quadro) {
    return (
      <EstadoTela
        estado="erro"
        mensagem={erro ?? "Quadro de placas indisponível"}
        onTentarNovamente={() => void carregar()}
      />
    );
  }

  const mapearPlacaCard = (p: PlacaDto): CardPlacaDnd => ({
    id: p.id,
    titulo: p.codigo,
    subtitulo: `${p.material} | ${p.altura_cm}x${p.comprimento_cm} cm | ${p.pretensao}`,
    rotulo:
      p.imovel_id !== null
        ? { texto: `Imóvel #${p.imovel_id}`, tom: "info" }
        : { texto: `v${p.versao}`, tom: "neutro" },
    placa: p,
    somenteLeitura: !podeEscrever,
  });

  const colunasQuadro: ColunaKanbanDnd<CardPlacaDnd>[] = [
    {
      chave: "minimo",
      titulo: "Mínimo",
      somenteLeitura: true,
      acaoCabecalho:
        podeEscrever && quadro.contadores.faltas > 0 ? (
          <Botao tamanho="sm" variante="primario" onClick={() => void criarFaltantes()}>
            Criar faltantes ({quadro.contadores.faltas})
          </Botao>
        ) : undefined,
      cards: quadro.colunas.minimo.map((m) => ({
        id: `min-${m.material}-${m.altura_cm}x${m.comprimento_cm}-${m.pretensao ?? "ambos"}`,
        titulo: `${m.material} ${m.altura_cm}x${m.comprimento_cm} cm | ${m.pretensao ?? "ambos"}`,
        subtitulo: `Disponível: ${m.quantidade_disponivel ?? 0} / Mínimo: ${m.quantidade_minima}`,
        rotulo:
          (m.falta ?? 0) > 0
            ? { texto: `Falta ${m.falta}`, tom: "aviso" }
            : { texto: "Ok", tom: "ok" },
        somenteLeitura: true,
      })),
    },
    {
      chave: "a_fazer",
      titulo: "A fazer",
      acaoCabecalho: podeEscrever ? (
        <Botao
          tamanho="sm"
          variante="secundario"
          icone={<Plus size={13} aria-hidden="true" />}
          aria-label="Adicionar placa em A fazer"
          onClick={() => abrirNova("a_fazer")}
        >
          Adicionar
        </Botao>
      ) : undefined,
      cards: quadro.colunas.a_fazer.map(mapearPlacaCard),
    },
    {
      chave: "estoque",
      titulo: "Estoque",
      acaoCabecalho: podeEscrever ? (
        <Botao
          tamanho="sm"
          variante="secundario"
          icone={<Plus size={13} aria-hidden="true" />}
          aria-label="Adicionar placa em Estoque"
          onClick={() => abrirNova("estoque")}
        >
          Adicionar
        </Botao>
      ) : undefined,
      cards: quadro.colunas.estoque.map(mapearPlacaCard),
    },
    {
      chave: "utilizadas",
      titulo: "Utilizadas",
      acaoCabecalho: podeEscrever ? (
        <Botao
          tamanho="sm"
          variante="secundario"
          icone={<Plus size={13} aria-hidden="true" />}
          aria-label="Adicionar placa em Utilizadas"
          onClick={() => abrirNova("utilizada")}
        >
          Adicionar
        </Botao>
      ) : undefined,
      cards: quadro.colunas.utilizadas.map(mapearPlacaCard),
    },
    {
      chave: "manutencao",
      titulo: "Manutenção",
      acaoCabecalho: podeEscrever ? (
        <Botao
          tamanho="sm"
          variante="secundario"
          icone={<Plus size={13} aria-hidden="true" />}
          aria-label="Adicionar placa em Manutenção"
          onClick={() => abrirNova("manutencao")}
        >
          Adicionar
        </Botao>
      ) : undefined,
      cards: quadro.colunas.manutencao.map(mapearPlacaCard),
    },
  ];

  const acoesToolbar = (
    <div
      className="lista-acoes"
      style={ocultaCabecalho ? { justifyContent: "flex-end", marginBottom: 12 } : undefined}
    >
      <Botao
        variante="secundario"
        icone={<RefreshCw size={15} aria-hidden="true" />}
        onClick={() => void carregar()}
      >
        Atualizar
      </Botao>
      {podeEscrever ? (
        <Botao
          variante="primario"
          icone={<Plus size={15} aria-hidden="true" />}
          onClick={() => abrirNova()}
        >
          Nova placa
        </Botao>
      ) : null}
    </div>
  );

  return (
    <section
      style={{ minWidth: 0 }}
      {...(ocultaCabecalho
        ? { "aria-label": "Placas e quadro de estoque" }
        : { "aria-labelledby": "titulo-placas" })}
    >
      {ocultaCabecalho ? (
        acoesToolbar
      ) : (
        <header className="lista-cabecalho" style={{ marginBottom: 16 }}>
          <div>
            <h1 id="titulo-placas" className="titulo-pagina" style={{ margin: 0 }}>
              Placas
            </h1>
          </div>
          {acoesToolbar}
        </header>
      )}

      {avisoConflito ? (
        <div style={{ marginBottom: 12 }}>
          <FaixaPendencia mensagem={avisoConflito} />
        </div>
      ) : null}

      <BarraAbas
        abas={ABAS_PLACAS}
        ativa={aba}
        rotulo="Visões de placas"
        onMudar={setAba}
        idPrefixo="tab-placas"
      />

      {aba === "quadro" ? (
        <KanbanDnd
          ariaLabel="Quadro de 5 colunas de placas"
          colunas={colunasQuadro}
          onMover={aoMoverCard}
          obterAcoesCard={(card) =>
            card.placa ? (
              <>
                <Botao
                  tamanho="sm"
                  icone={<History size={13} aria-hidden="true" />}
                  aria-label={`Histórico ${card.placa.codigo}`}
                  onClick={() => card.placa && void abrirHistorico(card.placa)}
                >
                  Histórico
                </Botao>
                {podeEscrever ? (
                  <Botao tamanho="sm" onClick={() => card.placa && abrirEditar(card.placa)}>
                    Editar
                  </Botao>
                ) : null}
                {podeGerenciar ? (
                  <Botao
                    tamanho="sm"
                    variante="perigo"
                    aria-label={`Excluir ${card.placa.codigo}`}
                    onClick={() => card.placa && setExcluirPlaca(card.placa)}
                  >
                    Excluir
                  </Botao>
                ) : null}
              </>
            ) : null
          }
        />
      ) : aba === "lista" ? (
        <TabelaDados
          legenda="Listagem de placas"
          linhas={lista}
          obterId={(p) => p.id}
          colunas={[
            { chave: "codigo", titulo: "Código", renderizar: (p) => p.codigo },
            {
              chave: "dimensoes",
              titulo: "Dimensões",
              renderizar: (p) => `${p.altura_cm} x ${p.comprimento_cm} cm`,
            },
            { chave: "material", titulo: "Material", renderizar: (p) => p.material },
            { chave: "pretensao", titulo: "Pretensão", renderizar: (p) => p.pretensao },
            {
              chave: "estado",
              titulo: "Estado",
              renderizar: (p) => <SeloStatus tom="info" texto={p.estado} />,
            },
            {
              chave: "acoes",
              titulo: "Ações",
              renderizar: (p) => (
                <div className="lista-acoes">
                  <Botao tamanho="sm" onClick={() => void abrirHistorico(p)}>
                    Histórico
                  </Botao>
                  {podeEscrever ? (
                    <Botao tamanho="sm" onClick={() => abrirEditar(p)}>
                      Editar
                    </Botao>
                  ) : null}
                  {podeGerenciar ? (
                    <Botao tamanho="sm" variante="perigo" onClick={() => setExcluirPlaca(p)}>
                      Excluir
                    </Botao>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      ) : (
        <section className="cartao" aria-label="Configuração de mínimos">
          <div className="lista-cabecalho" style={{ marginBottom: 12 }}>
            <h2 className="titulo-pagina" style={{ margin: 0 }}>
              Estoque mínimo por modelo (cm)
            </h2>
            {podeGerenciar ? (
              <Botao variante="primario" onClick={() => void salvarMinimos()}>
                Salvar mínimos
              </Botao>
            ) : null}
          </div>

          {podeGerenciar ? (
            <div className="admin-filtros-linha">
              <div className="campo-grupo">
                <label htmlFor="min-mat" className="campo-rotulo">
                  Material
                </label>
                <select
                  id="min-mat"
                  className="campo-input"
                  value={novoMinMaterial}
                  onChange={(e) => setNovoMinMaterial(e.target.value as MaterialPlaca)}
                >
                  {MATERIAIS_PLACA.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="campo-grupo">
                <label htmlFor="min-pretensao" className="campo-rotulo">
                  Pretensão
                </label>
                <select
                  id="min-pretensao"
                  className="campo-input"
                  value={novoMinPretensao}
                  onChange={(e) => setNovoMinPretensao(e.target.value as PretensaoPlaca)}
                >
                  {PRETENSOES_PLACA.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div className="campo-grupo">
                <label htmlFor="min-alt" className="campo-rotulo">
                  Altura (cm)
                </label>
                <input
                  id="min-alt"
                  type="number"
                  className="campo-input"
                  value={novoMinAlt}
                  onChange={(e) => setNovoMinAlt(e.target.value)}
                />
              </div>
              <div className="campo-grupo">
                <label htmlFor="min-comp" className="campo-rotulo">
                  Comprimento (cm)
                </label>
                <input
                  id="min-comp"
                  type="number"
                  className="campo-input"
                  value={novoMinComp}
                  onChange={(e) => setNovoMinComp(e.target.value)}
                />
              </div>
              <div className="campo-grupo">
                <label htmlFor="min-qtd" className="campo-rotulo">
                  Mínimo
                </label>
                <input
                  id="min-qtd"
                  type="number"
                  className="campo-input"
                  value={novoMinQtd}
                  onChange={(e) => setNovoMinQtd(e.target.value)}
                />
              </div>
              <Botao onClick={adicionarRegraMinimo}>Adicionar / atualizar regra</Botao>
            </div>
          ) : null}

          <TabelaDados
            legenda="Regras de estoque mínimo"
            linhas={minimos}
            obterId={(m) =>
              `${m.material}-${m.altura_cm}-${m.comprimento_cm}-${m.pretensao ?? "ambos"}`
            }
            colunas={[
              { chave: "material", titulo: "Material", renderizar: (m) => m.material },
              {
                chave: "pretensao",
                titulo: "Pretensão",
                renderizar: (m) => m.pretensao ?? "ambos",
              },
              {
                chave: "dimensoes",
                titulo: "Dimensões",
                renderizar: (m) => `${m.altura_cm} x ${m.comprimento_cm} cm`,
              },
              {
                chave: "minimo",
                titulo: "Quantidade mínima",
                numerica: true,
                renderizar: (m) => m.quantidade_minima,
              },
              ...(podeGerenciar
                ? [
                    {
                      chave: "acoes",
                      titulo: "Ações",
                      renderizar: (m: PlacaMinimoQuadroDto) => (
                        <div className="lista-acoes">
                          <Botao tamanho="sm" onClick={() => editarMinimo(m)}>
                            Editar
                          </Botao>
                          <Botao tamanho="sm" variante="perigo" onClick={() => setExcluirMinimo(m)}>
                            Excluir
                          </Botao>
                        </div>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </section>
      )}

      <Drawer
        aberto={drawerForm}
        titulo={editando ? `Editar placa ${editando.codigo}` : "Nova placa"}
        onFechar={() => setDrawerForm(false)}
      >
        <form onSubmit={(e) => void salvarPlaca(e)} noValidate>
          <FormSecao titulo="Especificação em centímetros" colunas={1}>
            <CampoForm
              rotulo="Altura (cm)"
              obrigatorio
              renderControle={({ id, required }) => (
                <input
                  id={id}
                  type="number"
                  className="campo-input"
                  value={alturaCm}
                  onChange={(e) => setAlturaCm(e.target.value)}
                  required={required}
                />
              )}
            />
            <CampoForm
              rotulo="Comprimento (cm)"
              obrigatorio
              renderControle={({ id, required }) => (
                <input
                  id={id}
                  type="number"
                  className="campo-input"
                  value={comprimentoCm}
                  onChange={(e) => setComprimentoCm(e.target.value)}
                  required={required}
                />
              )}
            />
            <CampoForm
              rotulo="Material"
              renderControle={({ id }) => (
                <select
                  id={id}
                  className="campo-input"
                  value={material}
                  onChange={(e) => setMaterial(e.target.value as MaterialPlaca)}
                >
                  {MATERIAIS_PLACA.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              )}
            />
            <CampoForm
              rotulo="Pretensão"
              renderControle={({ id }) => (
                <select
                  id={id}
                  className="campo-input"
                  value={pretensao}
                  onChange={(e) => setPretensao(e.target.value as PretensaoPlaca)}
                >
                  {PRETENSOES_PLACA.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              )}
            />
            {!editando ? (
              <>
                <CampoForm
                  rotulo="Estado inicial"
                  renderControle={({ id }) => (
                    <select
                      id={id}
                      className="campo-input"
                      value={estadoInicial}
                      onChange={(e) => {
                        const novoEstado = e.target.value as EstadoPlaca;
                        setEstadoInicial(novoEstado);
                        if (novoEstado === "utilizada" && !imovelInicialId && imoveis[0]) {
                          setImovelInicialId(String(imoveis[0].id));
                        }
                      }}
                    >
                      <option value="estoque">Estoque</option>
                      <option value="a_fazer">A fazer</option>
                      <option value="utilizada">Utilizada</option>
                      <option value="manutencao">Manutenção</option>
                    </select>
                  )}
                />
                {estadoInicial === "utilizada" ? (
                  <CampoForm
                    rotulo="Imóvel vinculado"
                    obrigatorio
                    renderControle={({ id, required }) => (
                      <select
                        id={id}
                        className="campo-input"
                        value={imovelInicialId}
                        onChange={(e) => setImovelInicialId(e.target.value)}
                        required={required}
                      >
                        <option value="">Selecione um imóvel...</option>
                        {imoveis.map((im) => (
                          <option key={im.id} value={String(im.id)}>
                            {im.codigo} - {im.logradouro}, {im.numero}
                          </option>
                        ))}
                      </select>
                    )}
                  />
                ) : null}
              </>
            ) : null}
            <CampoForm
              rotulo="Observações"
              renderControle={({ id }) => (
                <textarea
                  id={id}
                  rows={3}
                  className="campo-input"
                  style={{ height: "auto", padding: "8px 10px" }}
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                />
              )}
            />
          </FormSecao>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao variante="secundario" onClick={() => setDrawerForm(false)}>
              Cancelar
            </Botao>
            <Botao type="submit" variante="primario">
              Salvar placa
            </Botao>
          </div>
        </form>
      </Drawer>

      <Drawer
        aberto={Boolean(moverParaUtilizada)}
        titulo={`Vincular imóvel à placa ${moverParaUtilizada?.codigo ?? ""}`}
        onFechar={() => setMoverParaUtilizada(null)}
      >
        <FormSecao titulo="Destino: Utilizadas" colunas={1}>
          <CampoForm
            rotulo="Imóvel vinculado"
            obrigatorio
            renderControle={({ id }) => (
              <select
                id={id}
                className="campo-input"
                value={imovelDestinoId}
                onChange={(e) => setImovelDestinoId(e.target.value)}
              >
                <option value="">Selecione um imóvel...</option>
                {imoveis.map((im) => (
                  <option key={im.id} value={String(im.id)}>
                    {im.codigo} - {im.logradouro}, {im.numero}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Observação da instalação"
            renderControle={({ id }) => (
              <input
                id={id}
                type="text"
                className="campo-input"
                value={obsMovimento}
                onChange={(e) => setObsMovimento(e.target.value)}
              />
            )}
          />
        </FormSecao>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <Botao variante="secundario" onClick={() => setMoverParaUtilizada(null)}>
            Cancelar
          </Botao>
          <Botao
            variante="primario"
            onClick={() => {
              if (!moverParaUtilizada) {
                return;
              }
              const imId = Number.parseInt(imovelDestinoId, 10);
              if (!Number.isInteger(imId) || imId <= 0) {
                notificar("erro", "Selecione o imóvel de instalação.");
                return;
              }
              const alvo = moverParaUtilizada;
              setMoverParaUtilizada(null);
              void executarMovimento(alvo, "utilizada", imId, obsMovimento);
            }}
          >
            Confirmar utilização
          </Botao>
        </div>
      </Drawer>

      <Drawer
        aberto={Boolean(historicoPlaca)}
        titulo={`Histórico de ${historicoPlaca?.codigo ?? ""}`}
        onFechar={() => setHistoricoPlaca(null)}
      >
        {movimentos.length === 0 ? (
          <p className="texto-apoio">Nenhum movimento registrado.</p>
        ) : (
          <ul>
            {movimentos.map((mv) => (
              <li key={mv.id} style={{ marginBottom: 8 }}>
                <strong>
                  {mv.de_estado ?? "início"} para {mv.para_estado}
                </strong>{" "}
                ({formatarDataHoraPtBr(mv.criado_em)}){mv.observacao ? `: ${mv.observacao}` : ""}
              </li>
            ))}
          </ul>
        )}
      </Drawer>

      <ConfirmacaoDialog
        aberto={Boolean(excluirMinimo)}
        titulo="Excluir estoque mínimo"
        mensagem={`Excluir a regra ${excluirMinimo?.material ?? ""} ${excluirMinimo?.altura_cm ?? ""}x${excluirMinimo?.comprimento_cm ?? ""} cm?`}
        destrutiva
        onConfirmar={() => {
          if (!excluirMinimo) {
            return;
          }
          const { material: mat, altura_cm, comprimento_cm, pretensao: pre } = excluirMinimo;
          setExcluirMinimo(null);
          void apagarMinimoPlacaApi({
            material: mat,
            altura_cm,
            comprimento_cm,
            pretensao: pre ?? "ambos",
          })
            .then(() => {
              notificar("sucesso", "Mínimo excluído.");
              return carregar();
            })
            .catch((causa) =>
              notificar(
                "erro",
                causa instanceof ErroApiCliente ? causa.message : "Erro ao excluir mínimo.",
              ),
            );
        }}
        onCancelar={() => setExcluirMinimo(null)}
      />

      <ConfirmacaoDialog
        aberto={Boolean(excluirPlaca)}
        titulo="Mover placa para lixeira"
        mensagem={
          excluirPlaca?.estado === "utilizada"
            ? `Enviar ${excluirPlaca.codigo} para a lixeira? Ela será desvinculada do imóvel #${excluirPlaca.imovel_id}.`
            : `Enviar ${excluirPlaca?.codigo ?? ""} para a lixeira?`
        }
        destrutiva
        onConfirmar={() => {
          if (!excluirPlaca) {
            return;
          }
          const alvo = excluirPlaca;
          setExcluirPlaca(null);
          void apagarPlacaApi(alvo.id)
            .then(() => {
              notificar("sucesso", "Placa movida para a lixeira.");
              return carregar();
            })
            .catch((causa) =>
              notificar(
                "erro",
                causa instanceof ErroApiCliente ? causa.message : "Erro ao excluir.",
              ),
            );
        }}
        onCancelar={() => setExcluirPlaca(null)}
      />
    </section>
  );
}
