import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../api/cliente.js";
import { Botao, useToast } from "../design/index.js";
import { criarNotaApi, listarNotasApi, type NotaDto } from "./produtividadeApi.js";

export function NotasVinculadasSecao({
  vinculo,
  podeEscrever = true,
}: {
  vinculo: { imovel_id?: number; lead_id?: number; pessoa_id?: number };
  podeEscrever?: boolean;
}) {
  const { notificar } = useToast();
  const [notas, setNotas] = useState<NotaDto[]>([]);
  const [titulo, setTitulo] = useState("");
  const [carregando, setCarregando] = useState(true);

  const imovelId = vinculo.imovel_id;
  const leadId = vinculo.lead_id;
  const pessoaId = vinculo.pessoa_id;

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const filtro = {
        ...(imovelId ? { imovel_id: imovelId } : {}),
        ...(leadId ? { lead_id: leadId } : {}),
        ...(pessoaId ? { pessoa_id: pessoaId } : {}),
      };
      const res = await listarNotasApi("ativa", filtro);
      setNotas(res.dados ?? []);
    } catch {
      setNotas([]);
    } finally {
      setCarregando(false);
    }
  }, [imovelId, leadId, pessoaId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function criar(e: FormEvent) {
    e.preventDefault();
    const limpo = titulo.trim();
    if (!limpo) {
      return;
    }
    try {
      await criarNotaApi({
        titulo: limpo,
        conteudo: { type: "doc", content: [{ type: "paragraph" }] },
        ...(imovelId ? { imovel_id: imovelId } : {}),
        ...(leadId ? { lead_id: leadId } : {}),
        ...(pessoaId ? { pessoa_id: pessoaId } : {}),
      });
      setTitulo("");
      notificar("sucesso", "Nota vinculada criada.");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao criar nota vinculada.",
      );
    }
  }

  return (
    <section
      className="cartao"
      aria-label="Notas vinculadas"
      style={{ padding: 16, display: "grid", gap: 10 }}
    >
      <strong style={{ fontSize: 14 }}>Notas ({notas.length})</strong>
      {carregando ? (
        <span style={{ fontSize: 12, color: "var(--muted)" }}>Carregando notas...</span>
      ) : notas.length === 0 ? (
        <span style={{ fontSize: 12, color: "var(--muted)" }}>Nenhuma nota vinculada.</span>
      ) : (
        <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4, fontSize: 13 }}>
          {notas.map((n) => (
            <li key={n.id}>{n.titulo}</li>
          ))}
        </ul>
      )}
      {podeEscrever ? (
        <form onSubmit={(e) => void criar(e)} style={{ display: "flex", gap: 8 }}>
          <input
            aria-label="Título da nova nota vinculada"
            type="text"
            className="campo-input"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder="Nova nota vinculada..."
          />
          <Botao type="submit" tamanho="sm">
            Criar nota
          </Botao>
        </form>
      ) : null}
    </section>
  );
}
