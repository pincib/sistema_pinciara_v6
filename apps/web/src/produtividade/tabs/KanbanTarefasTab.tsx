import { PRIORIDADES_CARD_KANBAN, type PrioridadeCardKanban } from "@pinciara/shared";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import {
  Botao,
  CampoForm,
  type CardKanbanDnd,
  type ColunaKanbanDnd,
  Drawer,
  EstadoTela,
  KanbanDnd,
  useToast,
} from "../../design/index.js";
import {
  adicionarChecklistCardApi,
  atualizarChecklistCardApi,
  buscarQuadroApi,
  criarCardKanbanApi,
  criarColunaKanbanApi,
  criarQuadroApi,
  type KanbanCardDto,
  type KanbanQuadroDto,
  listarQuadrosApi,
  moverCardKanbanApi,
} from "../produtividadeApi.js";

export function KanbanTarefasTab({ podeEscrever }: { podeEscrever: boolean }) {
  const { notificar } = useToast();
  const [quadros, setQuadros] = useState<Array<{ id: number; nome: string }>>([]);
  const [quadroId, setQuadroId] = useState<number | null>(null);
  const [quadro, setQuadro] = useState<KanbanQuadroDto | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [drawerCard, setDrawerCard] = useState<KanbanCardDto | null>(null);
  const [novoChecklist, setNovoChecklist] = useState("");
  const [drawerNovoCard, setDrawerNovoCard] = useState(false);
  const [novoTitulo, setNovoTitulo] = useState("");
  const [novaColunaId, setNovaColunaId] = useState("");
  const [novaPrioridade, setNovaPrioridade] = useState<PrioridadeCardKanban>("media");

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const res = await listarQuadrosApi();
      setQuadros(res.dados);
      const alvo = quadroId ?? res.dados[0]?.id ?? null;
      setQuadroId(alvo);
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
  }, [quadroId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function criarQuadroPadrao() {
    try {
      const criado = await criarQuadroApi({ nome: "Tarefas Gerais", tipo: "tarefas" });
      if (criado.colunas.length === 0) {
        for (const nomeCol of ["A fazer", "Em andamento", "Concluído"]) {
          await criarColunaKanbanApi(criado.id, { nome: nomeCol });
        }
      }
      setQuadroId(criado.id);
      notificar("sucesso", `Quadro "${criado.nome}" criado.`);
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao criar quadro.");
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
            <Botao onClick={() => void criarQuadroPadrao()}>Criar quadro inicial</Botao>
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
        <CampoForm
          rotulo="Quadro ativo"
          renderControle={({ id }) => (
            <select
              id={id}
              value={quadro.id}
              onChange={(e) => setQuadroId(Number.parseInt(e.target.value, 10))}
            >
              {quadros.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.nome}
                </option>
              ))}
            </select>
          )}
        />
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
            <Botao tamanho="sm" variante="secundario" onClick={() => setDrawerCard(full)}>
              Checklist ({full.checklist.filter((i) => i.feito).length}/{full.checklist.length})
            </Botao>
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
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
