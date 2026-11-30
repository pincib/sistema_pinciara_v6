import {
  PRIORIDADES_CARD_KANBAN,
  type PrioridadeCardKanban,
  TIPOS_QUADRO_KANBAN,
  type TipoQuadroKanban,
} from "@pinciara/shared";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import {
  Botao,
  CampoForm,
  type CardKanbanDnd,
  type ColunaKanbanDnd,
  ConfirmacaoDialog,
  Drawer,
  EstadoTela,
  KanbanDnd,
  useToast,
} from "../../design/index.js";
import { ObservacoesPainel } from "../ObservacoesPainel.js";
import {
  adicionarChecklistCardApi,
  atualizarChecklistCardApi,
  atualizarQuadroApi,
  buscarQuadroApi,
  criarCardKanbanApi,
  criarColunaKanbanApi,
  criarQuadroApi,
  type KanbanCardDto,
  type KanbanQuadroDto,
  listarQuadrosApi,
  moverCardKanbanApi,
  removerCardKanbanApi,
  removerQuadroApi,
} from "../produtividadeApi.js";

const CHAVE_ULTIMO_QUADRO = "pinciara:kanban:ultimoQuadroId";

const ROTULO_TIPO_QUADRO: Record<TipoQuadroKanban, string> = {
  tarefas: "Tarefas",
  funil_interno: "Funil interno",
  geral: "Geral",
};

function lerUltimoQuadroId(): number | null {
  try {
    const raw = window.localStorage.getItem(CHAVE_ULTIMO_QUADRO);
    if (!raw) {
      return null;
    }
    const n = Number.parseInt(raw, 10);
    return Number.isInteger(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function salvarUltimoQuadroId(id: number | null): void {
  try {
    if (id === null) {
      window.localStorage.removeItem(CHAVE_ULTIMO_QUADRO);
    } else {
      window.localStorage.setItem(CHAVE_ULTIMO_QUADRO, String(id));
    }
  } catch {
    // ignore storage errors
  }
}

export function KanbanTarefasTab({
  podeEscrever,
  usuarioId,
}: {
  podeEscrever: boolean;
  usuarioId: number;
}) {
  const { notificar } = useToast();
  const [quadros, setQuadros] = useState<
    Array<{ id: number; nome: string; tipo: TipoQuadroKanban }>
  >([]);
  const [quadroId, setQuadroId] = useState<number | null>(() => lerUltimoQuadroId());
  const [quadro, setQuadro] = useState<KanbanQuadroDto | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [drawerCard, setDrawerCard] = useState<KanbanCardDto | null>(null);
  const [novoChecklist, setNovoChecklist] = useState("");
  const [drawerNovoCard, setDrawerNovoCard] = useState(false);
  const [novoTitulo, setNovoTitulo] = useState("");
  const [novaColunaId, setNovaColunaId] = useState("");
  const [novaPrioridade, setNovaPrioridade] = useState<PrioridadeCardKanban>("media");

  const [drawerQuadro, setDrawerQuadro] = useState<"criar" | "renomear" | null>(null);
  const [nomeQuadroForm, setNomeQuadroForm] = useState("");
  const [tipoQuadroForm, setTipoQuadroForm] = useState<TipoQuadroKanban>("tarefas");
  const [confirmarArquivar, setConfirmarArquivar] = useState(false);
  const [cardParaExcluir, setCardParaExcluir] = useState<KanbanCardDto | null>(null);

  const selecionarQuadro = useCallback((id: number | null) => {
    setQuadroId(id);
    salvarUltimoQuadroId(id);
  }, []);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const res = await listarQuadrosApi();
      setQuadros(res.dados);
      const existeAtual = quadroId !== null && res.dados.some((q) => q.id === quadroId);
      const alvo = existeAtual ? quadroId : (res.dados[0]?.id ?? null);
      if (alvo !== quadroId) {
        selecionarQuadro(alvo);
      }
      if (alvo !== null) {
        setQuadro(await buscarQuadroApi(alvo));
      } else {
        setQuadro(null);
      }
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar Kanban.");
    } finally {
      setCarregando(false);
    }
  }, [quadroId, selecionarQuadro]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function criarQuadroComColunas(nome: string, tipo: TipoQuadroKanban) {
    try {
      const criado = await criarQuadroApi({ nome, tipo });
      if (criado.colunas.length === 0) {
        for (const nomeCol of ["A fazer", "Em andamento", "Concluído"]) {
          await criarColunaKanbanApi(criado.id, { nome: nomeCol });
        }
      }
      selecionarQuadro(criado.id);
      notificar("sucesso", `Quadro "${criado.nome}" criado.`);
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao criar quadro.");
    }
  }

  async function salvarQuadroForm(e: FormEvent) {
    e.preventDefault();
    const nome = nomeQuadroForm.trim();
    if (!nome) {
      return;
    }
    if (drawerQuadro === "criar") {
      setDrawerQuadro(null);
      await criarQuadroComColunas(nome, tipoQuadroForm);
      return;
    }
    if (drawerQuadro === "renomear" && quadro) {
      try {
        await atualizarQuadroApi(quadro.id, { nome, tipo: tipoQuadroForm });
        setDrawerQuadro(null);
        notificar("sucesso", "Quadro atualizado.");
        await carregar();
      } catch (causa) {
        notificar(
          "erro",
          causa instanceof ErroApiCliente ? causa.message : "Erro ao renomear quadro.",
        );
      }
    }
  }

  async function arquivarQuadroAtual() {
    if (!quadro) {
      return;
    }
    setConfirmarArquivar(false);
    try {
      await removerQuadroApi(quadro.id);
      const restante = quadros.find((q) => q.id !== quadro.id)?.id ?? null;
      selecionarQuadro(restante);
      notificar("sucesso", `Quadro "${quadro.nome}" arquivado.`);
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao arquivar quadro.",
      );
    }
  }

  async function moverCard(cardId: string | number, paraColunaStr: string) {
    if (!quadro) {
      return;
    }
    const idNum = typeof cardId === "number" ? cardId : Number.parseInt(cardId, 10);
    const paraColunaId = Number.parseInt(paraColunaStr, 10);
    const card = quadro.colunas.flatMap((c) => c.cards).find((c) => c.id === idNum);
    if (!card || card.coluna_id === paraColunaId) {
      return;
    }
    try {
      await moverCardKanbanApi(card.id, { colunaId: paraColunaId, versao: card.versao });
      notificar("sucesso", "Tarefa movida.");
      await carregar();
    } catch (causa) {
      if (causa instanceof ErroApiCliente && causa.status === 409) {
        notificar(
          "erro",
          "Este cartão foi alterado por outro usuário. Recarregando quadro atualizado.",
        );
      } else {
        notificar(
          "erro",
          causa instanceof ErroApiCliente ? causa.message : "Conflito ao mover tarefa.",
        );
      }
      await carregar();
    }
  }

  async function salvarNovoCard(e: FormEvent) {
    e.preventDefault();
    if (!quadro || !novoTitulo.trim()) {
      return;
    }
    const colId = Number.parseInt(novaColunaId || String(quadro.colunas[0]?.id ?? 0), 10);
    if (!colId) {
      return;
    }
    try {
      await criarCardKanbanApi(quadro.id, {
        coluna_id: colId,
        titulo: novoTitulo.trim(),
        prioridade: novaPrioridade,
      });
      setNovoTitulo("");
      setDrawerNovoCard(false);
      notificar("sucesso", "Tarefa adicionada ao quadro.");
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao criar tarefa.");
    }
  }

  async function excluirCard() {
    const card = cardParaExcluir;
    if (!card) {
      return;
    }
    setCardParaExcluir(null);
    try {
      await removerCardKanbanApi(card.id);
      notificar("sucesso", "Tarefa excluída.");
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao excluir tarefa.",
      );
    }
    await carregar();
  }

  async function incluirChecklist(e: FormEvent) {
    e.preventDefault();
    if (!drawerCard || !novoChecklist.trim()) {
      return;
    }
    try {
      const item = await adicionarChecklistCardApi(drawerCard.id, novoChecklist.trim());
      setDrawerCard({ ...drawerCard, checklist: [...drawerCard.checklist, item] });
      setNovoChecklist("");
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro no checklist.");
    }
  }

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Carregando quadro de tarefas..." />;
  }
  if (erro) {
    return <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />;
  }
  if (!quadro) {
    return (
      <EstadoTela
        estado="vazio"
        titulo="Nenhum quadro de tarefas criado"
        descricao="Crie o primeiro quadro para organizar tarefas por colunas."
        acao={
          podeEscrever ? (
            <Botao onClick={() => void criarQuadroComColunas("Tarefas Gerais", "tarefas")}>
              Criar quadro inicial
            </Botao>
          ) : undefined
        }
      />
    );
  }

  const colunas: ColunaKanbanDnd<CardKanbanDnd>[] = quadro.colunas.map((col) => ({
    chave: String(col.id),
    titulo: col.nome,
    cards: col.cards.map((c) => ({
      id: c.id,
      titulo: c.titulo,
      ...(c.prazo ? { prazo: c.prazo } : {}),
      rotulo: {
        texto: c.prioridade,
        tom: c.prioridade === "urgente" || c.prioridade === "alta" ? "erro" : "info",
      },
      somenteLeitura: !podeEscrever,
    })),
  }));

  const destinos = quadro.colunas.map((c) => ({ chave: String(c.id), titulo: c.nome }));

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
          <CampoForm
            rotulo="Quadro ativo"
            renderControle={({ id }) => (
              <select
                id={id}
                value={quadro.id}
                onChange={(e) => selecionarQuadro(Number.parseInt(e.target.value, 10))}
              >
                {quadros.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.nome} ({ROTULO_TIPO_QUADRO[q.tipo]})
                  </option>
                ))}
              </select>
            )}
          />
          {podeEscrever ? (
            <>
              <Botao
                tamanho="sm"
                variante="secundario"
                onClick={() => {
                  setNomeQuadroForm("");
                  setTipoQuadroForm("tarefas");
                  setDrawerQuadro("criar");
                }}
              >
                Novo quadro
              </Botao>
              <Botao
                tamanho="sm"
                variante="secundario"
                onClick={() => {
                  setNomeQuadroForm(quadro.nome);
                  setTipoQuadroForm(quadro.tipo);
                  setDrawerQuadro("renomear");
                }}
              >
                Renomear quadro
              </Botao>
              <Botao tamanho="sm" variante="perigo" onClick={() => setConfirmarArquivar(true)}>
                Arquivar quadro
              </Botao>
            </>
          ) : null}
        </div>
        {podeEscrever ? (
          <Botao
            onClick={() => {
              setNovaColunaId(String(quadro.colunas[0]?.id ?? ""));
              setDrawerNovoCard(true);
            }}
          >
            Nova tarefa
          </Botao>
        ) : null}
      </div>

      <KanbanDnd
        ariaLabel="Quadro de tarefas"
        colunas={colunas}
        destinosPermitidos={destinos}
        onMover={(id, para) => void moverCard(id, para)}
        obterAcoesCard={(card) => {
          const full = quadro.colunas
            .flatMap((c) => c.cards)
            .find(
              (x) =>
                x.id === (typeof card.id === "number" ? card.id : Number.parseInt(card.id, 10)),
            );
          return full ? (
            <>
              <Botao tamanho="sm" variante="secundario" onClick={() => setDrawerCard(full)}>
                Checklist ({full.checklist.filter((i) => i.feito).length}/{full.checklist.length})
              </Botao>
              {podeEscrever ? (
                <Botao tamanho="sm" variante="perigo" onClick={() => setCardParaExcluir(full)}>
                  Excluir
                </Botao>
              ) : null}
            </>
          ) : null;
        }}
      />

      <Drawer
        aberto={drawerNovoCard}
        titulo="Nova tarefa"
        onFechar={() => setDrawerNovoCard(false)}
      >
        <form onSubmit={(e) => void salvarNovoCard(e)} style={{ display: "grid", gap: 12 }}>
          <CampoForm
            rotulo="Título"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={novoTitulo}
                onChange={(e) => setNovoTitulo(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Coluna"
            renderControle={({ id }) => (
              <select
                id={id}
                value={novaColunaId}
                onChange={(e) => setNovaColunaId(e.target.value)}
              >
                {quadro.colunas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Prioridade"
            renderControle={({ id }) => (
              <select
                id={id}
                value={novaPrioridade}
                onChange={(e) => setNovaPrioridade(e.target.value as PrioridadeCardKanban)}
              >
                {PRIORIDADES_CARD_KANBAN.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            )}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setDrawerNovoCard(false)}>
              Cancelar
            </Botao>
            <Botao type="submit">Criar tarefa</Botao>
          </div>
        </form>
      </Drawer>

      <Drawer
        aberto={drawerCard !== null}
        titulo={drawerCard ? drawerCard.titulo : "Detalhes"}
        onFechar={() => setDrawerCard(null)}
      >
        {drawerCard ? (
          <div style={{ display: "grid", gap: 12 }}>
            {drawerCard.checklist.map((item) => (
              <label
                key={item.id}
                style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}
              >
                <input
                  type="checkbox"
                  checked={item.feito}
                  disabled={!podeEscrever}
                  onChange={(e) =>
                    void atualizarChecklistCardApi(item.id, e.target.checked)
                      .then((atual) => {
                        setDrawerCard({
                          ...drawerCard,
                          checklist: drawerCard.checklist.map((c) =>
                            c.id === atual.id ? atual : c,
                          ),
                        });
                        void carregar();
                      })
                      .catch(() => notificar("erro", "Erro ao atualizar checklist."))
                  }
                />
                <span>{item.texto}</span>
              </label>
            ))}
            {podeEscrever ? (
              <form onSubmit={(e) => void incluirChecklist(e)} style={{ display: "flex", gap: 8 }}>
                <input
                  aria-label="Novo item do checklist"
                  type="text"
                  value={novoChecklist}
                  onChange={(e) => setNovoChecklist(e.target.value)}
                  placeholder="Adicionar item..."
                />
                <Botao type="submit" tamanho="sm">
                  Incluir
                </Botao>
              </form>
            ) : null}
            <ObservacoesPainel
              alvo="card"
              id={drawerCard.id}
              podeEscrever={podeEscrever}
              usuarioId={usuarioId}
            />
          </div>
        ) : null}
      </Drawer>
      <Drawer
        aberto={drawerQuadro !== null}
        titulo={drawerQuadro === "criar" ? "Novo quadro" : "Renomear quadro"}
        onFechar={() => setDrawerQuadro(null)}
      >
        <form onSubmit={(e) => void salvarQuadroForm(e)} style={{ display: "grid", gap: 12 }}>
          <CampoForm
            rotulo="Nome do quadro"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={nomeQuadroForm}
                onChange={(e) => setNomeQuadroForm(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Tipo"
            renderControle={({ id }) => (
              <select
                id={id}
                value={tipoQuadroForm}
                onChange={(e) => setTipoQuadroForm(e.target.value as TipoQuadroKanban)}
              >
                {TIPOS_QUADRO_KANBAN.map((t) => (
                  <option key={t} value={t}>
                    {ROTULO_TIPO_QUADRO[t]}
                  </option>
                ))}
              </select>
            )}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setDrawerQuadro(null)}>
              Cancelar
            </Botao>
            <Botao type="submit">
              {drawerQuadro === "criar" ? "Criar quadro" : "Salvar alterações"}
            </Botao>
          </div>
        </form>
      </Drawer>

      <ConfirmacaoDialog
        aberto={cardParaExcluir !== null}
        titulo="Excluir tarefa"
        mensagem={`Deseja excluir a tarefa "${cardParaExcluir?.titulo ?? ""}"? Checklist e observações também serão apagados.`}
        textoConfirmar="Excluir"
        destrutiva
        onCancelar={() => setCardParaExcluir(null)}
        onConfirmar={() => void excluirCard()}
      />

      <ConfirmacaoDialog
        aberto={confirmarArquivar}
        titulo="Arquivar quadro"
        mensagem={`Deseja arquivar o quadro "${quadro.nome}"?`}
        textoConfirmar="Arquivar"
        destrutiva
        onCancelar={() => setConfirmarArquivar(false)}
        onConfirmar={() => void arquivarQuadroAtual()}
      />
    </div>
  );
}
