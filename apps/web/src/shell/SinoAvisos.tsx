import { Bell } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  type AvisoResumoDto,
  listarAvisosResumo,
  marcarTodosAvisosLidos,
  obterContadorAvisos,
} from "../api/cliente.js";
import { Botao, useToast } from "../design/index.js";

export function SinoAvisos() {
  const { notificar } = useToast();
  const containerRef = useRef<HTMLDivElement>(null);

  const [naoLidos, setNaoLidos] = useState(0);
  const [aberto, setAberto] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [avisos, setAvisos] = useState<AvisoResumoDto[]>([]);

  useEffect(() => {
    let ativo = true;
    obterContadorAvisos()
      .then((resposta) => {
        if (ativo) {
          setNaoLidos(resposta.nao_lidos ?? 0);
        }
      })
      .catch(() => {
        // Sessão pode estar sem acesso a avisos ou offline; mantém contador atual.
      });
    return () => {
      ativo = false;
    };
  }, []);

  const abrirPainel = useCallback(async () => {
    setAberto(true);
    setCarregando(true);
    try {
      const resposta = await listarAvisosResumo(5);
      setAvisos(resposta.dados ?? []);
      setNaoLidos(resposta.nao_lidos ?? 0);
    } catch {
      notificar("erro", "Não foi possível carregar os avisos.");
    } finally {
      setCarregando(false);
    }
  }, [notificar]);

  useEffect(() => {
    if (!aberto) {
      return;
    }
    const aoPressionarTecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") {
        setAberto(false);
      }
    };
    const aoClicarFora = (evento: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(evento.target as Node)) {
        setAberto(false);
      }
    };
    document.addEventListener("keydown", aoPressionarTecla);
    document.addEventListener("mousedown", aoClicarFora);
    return () => {
      document.removeEventListener("keydown", aoPressionarTecla);
      document.removeEventListener("mousedown", aoClicarFora);
    };
  }, [aberto]);

  async function aoMarcarTodosLidos(): Promise<void> {
    try {
      await marcarTodosAvisosLidos();
      setNaoLidos(0);
      setAvisos([]);
      notificar("sucesso", "Avisos marcados como lidos.");
    } catch {
      notificar("erro", "Não foi possível marcar os avisos como lidos.");
    }
  }

  const rotuloSino = naoLidos > 0 ? `Avisos (${naoLidos} não lidos)` : "Avisos";

  return (
    <div ref={containerRef} className="shell-sino-wrap">
      <button
        type="button"
        className="btn-nav"
        aria-haspopup="dialog"
        aria-expanded={aberto}
        onClick={() => (aberto ? setAberto(false) : void abrirPainel())}
      >
        <Bell size={16} aria-hidden="true" />
        <span className="sr-only">{rotuloSino}</span>
        {naoLidos > 0 ? (
          <span className="shell-badge" aria-hidden="true">
            {naoLidos}
          </span>
        ) : null}
      </button>

      {aberto ? (
        <section className="shell-popover-avisos" aria-label="Avisos recentes">
          <div className="shell-popover-cabecalho">
            <strong style={{ fontSize: 14 }}>Avisos</strong>
            {naoLidos > 0 ? (
              <Botao variante="fantasma" tamanho="sm" onClick={() => void aoMarcarTodosLidos()}>
                Marcar todos lidos
              </Botao>
            ) : null}
          </div>

          {carregando ? (
            <p className="texto-apoio" style={{ marginTop: 10 }}>
              Carregando avisos...
            </p>
          ) : avisos.length === 0 ? (
            <p className="texto-apoio" style={{ marginTop: 10 }}>
              Nenhum aviso não lido no momento.
            </p>
          ) : (
            <ul className="shell-lista-avisos">
              {avisos.map((aviso) => (
                <li key={aviso.id}>
                  <Link
                    className="shell-aviso-item"
                    to={aviso.link ?? "/ajuda"}
                    onClick={() => setAberto(false)}
                  >
                    <div>{aviso.mensagem}</div>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <div style={{ paddingTop: 6, borderTop: "1px solid var(--border)" }}>
            <Link
              to="/ajuda?aba=avisos"
              style={{ fontSize: 13, color: "var(--primary)", textDecoration: "none" }}
              onClick={() => setAberto(false)}
            >
              Ver todos os avisos e preferências
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}
