import { CheckCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { ErroApiCliente } from "../api/cliente.js";
import { formatarDataHoraPtBr } from "../design/formatadores.js";
import {
  Botao,
  CampoForm,
  EstadoTela,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../design/index.js";
import {
  type AvisoItemDto,
  atualizarPreferenciasAvisosApi,
  listarAvisosApi,
  marcarAvisoLidoApi,
  marcarTodosAvisosLidosApi,
  obterPreferenciasAvisosApi,
} from "./ajudaAvisosApi.js";

export function AvisosPage() {
  const { notificar } = useToast();
  const [filtroLido, setFiltroLido] = useState<"todos" | "nao_lidos" | "lidos">("todos");
  const [avisos, setAvisos] = useState<AvisoItemDto[]>([]);
  const [naoLidos, setNaoLidos] = useState(0);
  const [sinoAtivo, setSinoAtivo] = useState(true);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [lista, prefs] = await Promise.all([
        listarAvisosApi({
          lido: filtroLido === "todos" ? undefined : filtroLido === "lidos",
          pagina: 1,
          limite: 50,
        }),
        obterPreferenciasAvisosApi(),
      ]);
      setAvisos(lista.dados);
      setNaoLidos(lista.nao_lidos);
      setSinoAtivo(prefs.sino);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar avisos.");
    } finally {
      setCarregando(false);
    }
  }, [filtroLido]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function alternarSino(proximo: boolean) {
    setSinoAtivo(proximo);
    try {
      await atualizarPreferenciasAvisosApi(proximo);
      notificar("sucesso", "Preferência de avisos atualizada.");
    } catch (causa) {
      setSinoAtivo(!proximo);
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao salvar preferência.",
      );
    }
  }

  async function marcarUmLido(id: number) {
    try {
      await marcarAvisoLidoApi(id);
      notificar("sucesso", "Aviso marcado como lido.");
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao marcar aviso.");
    }
  }

  async function marcarTodosLidos() {
    try {
      const res = await marcarTodosAvisosLidosApi();
      notificar("sucesso", `${res.marcados} aviso(s) marcado(s) como lido(s).`);
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao limpar avisos.");
    }
  }

  return (
    <section
      aria-labelledby="titulo-avisos"
      style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}
    >
      <header className="lista-cabecalho">
        <div>
          <h1 id="titulo-avisos" className="titulo-pagina" style={{ margin: 0 }}>
            Avisos
          </h1>
          <p className="texto-apoio">
            Alertas operacionais in-app ({naoLidos} não lido(s)). O sino no topo exibe sempre a
            contagem atual.
          </p>
        </div>
        <div className="lista-acoes">
          {naoLidos > 0 ? (
            <Botao
              variante="secundario"
              icone={<CheckCheck size={15} aria-hidden="true" />}
              onClick={() => void marcarTodosLidos()}
            >
              Marcar todos como lidos
            </Botao>
          ) : null}
        </div>
      </header>

      <div
        className="cartao"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <CampoForm
          rotulo="Filtrar avisos"
          renderControle={({ id }) => (
            <select
              id={id}
              value={filtroLido}
              onChange={(e) => setFiltroLido(e.target.value as "todos" | "nao_lidos" | "lidos")}
            >
              <option value="todos">Todos</option>
              <option value="nao_lidos">Somente não lidos</option>
              <option value="lidos">Somente lidos</option>
            </select>
          )}
        />

        <label
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            fontSize: 13,
            paddingBottom: 6,
            cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            checked={sinoAtivo}
            onChange={(e) => void alternarSino(e.target.checked)}
          />
          <span>Exibir avisos no sino</span>
        </label>
      </div>

      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando avisos..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : avisos.length === 0 ? (
        <EstadoTela
          estado="vazio"
          titulo="Nenhum aviso neste filtro"
          descricao="Vencimentos e lembretes operacionais aparecerão aqui automaticamente."
        />
      ) : (
        <TabelaDados
          legenda="Lista de avisos do usuário"
          linhas={avisos}
          obterId={(a) => a.id}
          colunas={[
            {
              chave: "status",
              titulo: "Situação",
              renderizar: (a) => (
                <SeloStatus
                  tom={a.lido_em ? "neutro" : "aviso"}
                  texto={a.lido_em ? "Lido" : "Não lido"}
                />
              ),
            },
            { chave: "tipo", titulo: "Tipo", renderizar: (a) => a.tipo },
            {
              chave: "mensagem",
              titulo: "Mensagem",
              renderizar: (a) => (
                <div style={{ display: "grid", gap: 2 }}>
                  <span>{a.mensagem}</span>
                  {a.link ? (
                    <Link to={a.link} style={{ fontSize: 12 }}>
                      Abrir registro relacionado
                    </Link>
                  ) : null}
                </div>
              ),
            },
            {
              chave: "criado_em",
              titulo: "Data",
              renderizar: (a) => formatarDataHoraPtBr(a.criado_em),
            },
            {
              chave: "acoes",
              titulo: "Ações",
              renderizar: (a) =>
                a.lido_em ? (
                  <span style={{ fontSize: 12, color: "var(--muted)" }}>Lido</span>
                ) : (
                  <Botao tamanho="sm" variante="secundario" onClick={() => void marcarUmLido(a.id)}>
                    Marcar aviso como lido
                  </Botao>
                ),
            },
          ]}
        />
      )}
    </section>
  );
}
