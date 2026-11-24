import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../api/cliente.js";
import { formatarDataHoraPtBr } from "../design/formatadores.js";
import { Botao, useToast } from "../design/index.js";
import {
  criarObservacaoCardApi,
  criarObservacaoEventoApi,
  listarObservacoesCardApi,
  listarObservacoesEventoApi,
  type ObservacaoProdutividadeDto,
  removerObservacaoApi,
} from "./produtividadeApi.js";

export function ObservacoesPainel({
  alvo,
  id,
  podeEscrever,
  usuarioId,
}: {
  alvo: "card" | "evento";
  id: number;
  podeEscrever: boolean;
  usuarioId: number;
}) {
  const { notificar } = useToast();
  const [itens, setItens] = useState<ObservacaoProdutividadeDto[]>([]);
  const [texto, setTexto] = useState("");
  const [carregando, setCarregando] = useState(true);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const res =
        alvo === "card"
          ? await listarObservacoesCardApi(id)
          : await listarObservacoesEventoApi(id);
      setItens(res.dados);
    } catch {
      setItens([]);
    } finally {
      setCarregando(false);
    }
  }, [alvo, id]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function adicionar(e: FormEvent) {
    e.preventDefault();
    const limpo = texto.trim();
    if (!limpo) {
      return;
    }
    try {
      const criada =
        alvo === "card"
          ? await criarObservacaoCardApi(id, limpo)
          : await criarObservacaoEventoApi(id, limpo);
      setItens((prev) => [...prev, criada]);
      setTexto("");
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao salvar observação.",
      );
    }
  }

  async function excluir(obsId: number) {
    try {
      await removerObservacaoApi(obsId);
      setItens((prev) => prev.filter((o) => o.id !== obsId));
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao excluir observação.",
      );
    }
  }

  return (
    <div style={{ display: "grid", gap: 10, borderTop: "1px solid var(--border)", paddingTop: 12 }}>
      <strong style={{ fontSize: 13 }}>Observações ({itens.length})</strong>
      {carregando ? (
        <span style={{ fontSize: 12, color: "var(--muted)" }}>Carregando observações...</span>
      ) : itens.length === 0 ? (
        <span style={{ fontSize: 12, color: "var(--muted)" }}>Nenhuma observação registrada.</span>
      ) : (
        <div style={{ display: "grid", gap: 8 }}>
          {itens.map((o) => (
            <div
              key={o.id}
              className="cartao"
              style={{ padding: 10, display: "grid", gap: 4, fontSize: 13 }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <strong>{o.autor_nome}</strong>
                <span style={{ fontSize: 11, color: "var(--muted)" }}>
                  {formatarDataHoraPtBr(o.criado_em)}
                </span>
              </div>
              <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{o.texto}</p>
              {podeEscrever && usuarioId === o.autor_id ? (
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <Botao tamanho="sm" variante="perigo" onClick={() => void excluir(o.id)}>
                    Excluir observação
                  </Botao>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
      {podeEscrever ? (
        <form onSubmit={(e) => void adicionar(e)} style={{ display: "grid", gap: 8 }}>
          <textarea
            aria-label="Nova observação"
            rows={2}
            maxLength={2000}
            className="campo-input"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Adicionar observação..."
          />
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Botao type="submit" tamanho="sm">
              Adicionar observação
            </Botao>
          </div>
        </form>
      ) : null}
    </div>
  );
}
