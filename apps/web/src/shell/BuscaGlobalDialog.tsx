import type { ItemBuscaGlobalDto } from "@pinciara/shared";
import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { buscarGlobal, ErroApiCliente } from "../api/cliente.js";
import { Botao, SeloStatus } from "../design/index.js";

export interface BuscaGlobalDialogProps {
  aberto: boolean;
  aoFechar: () => void;
}

export function BuscaGlobalDialog({ aberto, aoFechar }: BuscaGlobalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const [termo, setTermo] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultados, setResultados] = useState<ItemBuscaGlobalDto[]>([]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (aberto) {
      if (!dialog.hasAttribute("open")) {
        if (typeof dialog.showModal === "function") {
          dialog.showModal();
        } else {
          dialog.setAttribute("open", "");
        }
      }
      inputRef.current?.focus();
    } else if (dialog.hasAttribute("open")) {
      dialog.close?.();
      dialog.removeAttribute("open");
    }
  }, [aberto]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    const aoCancelar = (evento: Event) => {
      evento.preventDefault();
      aoFechar();
    };
    const aoClicarFora = (evento: MouseEvent) => {
      if (evento.target === dialog) {
        aoFechar();
      }
    };
    dialog.addEventListener("cancel", aoCancelar);
    dialog.addEventListener("click", aoClicarFora);
    return () => {
      dialog.removeEventListener("cancel", aoCancelar);
      dialog.removeEventListener("click", aoClicarFora);
    };
  }, [aoFechar]);

  useEffect(() => {
    if (!aberto) {
      return;
    }
    const consulta = termo.trim();
    if (consulta.length < 2) {
      setResultados([]);
      setErro(null);
      setCarregando(false);
      return;
    }

    const controlador = new AbortController();
    const timer = window.setTimeout(async () => {
      setCarregando(true);
      setErro(null);
      try {
        const resposta = await buscarGlobal(consulta, 10);
        if (!controlador.signal.aborted) {
          setResultados(resposta.dados ?? []);
        }
      } catch (causa) {
        if (!controlador.signal.aborted) {
          setErro(
            causa instanceof ErroApiCliente
              ? causa.message
              : "Não foi possível consultar a busca agora.",
          );
          setResultados([]);
        }
      } finally {
        if (!controlador.signal.aborted) {
          setCarregando(false);
        }
      }
    }, 80);

    return () => {
      controlador.abort();
      window.clearTimeout(timer);
    };
  }, [aberto, termo]);

  function selecionarResultado(item: ItemBuscaGlobalDto): void {
    aoFechar();
    navigate(item.rota);
  }

  return (
    <dialog ref={dialogRef} className="modal-busca" aria-labelledby="busca-global-titulo">
      <div className="busca-global-corpo">
        <div className="busca-global-cabecalho">
          <h2 id="busca-global-titulo" style={{ margin: 0, fontSize: 16 }}>
            Busca global
          </h2>
          <Botao variante="fantasma" tamanho="sm" aria-label="Fechar busca" onClick={aoFechar}>
            <X size={16} aria-hidden="true" />
          </Botao>
        </div>

        <search className="busca-global-form">
          <Search size={18} aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            className="busca-global-input"
            aria-label="Buscar por código, nome, placa ou documento"
            placeholder="Digite ao menos 2 caracteres (ex.: IM00001, Carlos, PE00007)"
            value={termo}
            onChange={(evento) => setTermo(evento.target.value)}
            onKeyDown={(evento) => {
              if (evento.key === "Escape") {
                evento.preventDefault();
                aoFechar();
              }
            }}
          />
        </search>

        <output aria-live="polite" style={{ fontSize: 12, color: "var(--muted)" }}>
          {termo.trim().length < 2
            ? "Digite ao menos 2 caracteres para buscar."
            : carregando
              ? "Buscando registros..."
              : erro
                ? erro
                : `${resultados.length} resultado(s) encontrado(s).`}
        </output>

        {resultados.length > 0 ? (
          <ul className="busca-resultados">
            {resultados.map((item) => (
              <li key={`${item.entidade}-${item.id}`}>
                <button
                  type="button"
                  className="busca-resultado-btn"
                  onClick={() => selecionarResultado(item)}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>
                      <span className="num" style={{ marginRight: 8 }}>
                        {item.codigo}
                      </span>
                      {item.titulo}
                    </div>
                    <div className="busca-resultado-meta">
                      <span>{item.subtitulo}</span>
                      {item.documentoMascarado ? (
                        <span className="num">{item.documentoMascarado}</span>
                      ) : null}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    {item.pendente ? <SeloStatus tom="aviso" texto="Pendente" /> : null}
                    <SeloStatus tom="neutro" texto={item.entidade} />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </dialog>
  );
}
