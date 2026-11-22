import { ACOES_AUDITORIA } from "@pinciara/shared";
import { useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import { formatarDataHoraPtBr } from "../../design/formatadores.js";
import { Botao, Drawer, EstadoTela, SeloStatus, TabelaDados } from "../../design/index.js";
import { listarAuditoriaApi, type RegistroAuditoriaDto } from "../nucleoApi.js";

export function AdminAuditoriaTab() {
  const [registros, setRegistros] = useState<RegistroAuditoriaDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [pagina, setPagina] = useState(1);
  const [total, setTotal] = useState(0);

  const [entidade, setEntidade] = useState("");
  const [acao, setAcao] = useState("");
  const [detalhe, setDetalhe] = useState<RegistroAuditoriaDto | null>(null);

  const carregar = useCallback(
    async (pagAtual: number) => {
      setCarregando(true);
      setErro(null);
      try {
        const res = await listarAuditoriaApi({
          pagina: pagAtual,
          limite: 25,
          entidade: entidade.trim() || undefined,
          acao: (acao || undefined) as (typeof ACOES_AUDITORIA)[number] | undefined,
        });
        setRegistros(res.dados);
        setTotal(res.total);
        setPagina(res.pagina);
      } catch (causa) {
        setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar auditoria.");
      } finally {
        setCarregando(false);
      }
    },
    [acao, entidade],
  );

  useEffect(() => {
    void carregar(1);
  }, [carregar]);

  return (
    <section aria-label="Registro de auditoria">
      <div className="admin-filtros-linha">
        <div className="campo-grupo">
          <label htmlFor="audit-entidade" className="campo-rotulo">
            Entidade
          </label>
          <input
            id="audit-entidade"
            type="text"
            className="campo-input"
            value={entidade}
            onChange={(e) => setEntidade(e.target.value)}
            placeholder="ex.: usuario, imovel"
          />
        </div>

        <div className="campo-grupo">
          <label htmlFor="audit-acao" className="campo-rotulo">
            Ação
          </label>
          <select
            id="audit-acao"
            className="campo-input"
            value={acao}
            onChange={(e) => setAcao(e.target.value)}
          >
            <option value="">Todas</option>
            {ACOES_AUDITORIA.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>

        <Botao variante="secundario" onClick={() => void carregar(1)}>
          Filtrar
        </Botao>
      </div>

      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando trilha de auditoria..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar(pagina)} />
      ) : registros.length === 0 ? (
        <EstadoTela estado="vazio" titulo="Nenhum evento para os filtros aplicados" />
      ) : (
        <>
          <TabelaDados
            legenda="Eventos encadeados de auditoria"
            linhas={registros}
            obterId={(r) => r.id}
            colunas={[
              {
                chave: "data",
                titulo: "Data/Hora",
                renderizar: (r) => formatarDataHoraPtBr(new Date(r.criado_em)),
              },
              {
                chave: "acao",
                titulo: "Ação",
                renderizar: (r) => <SeloStatus tom="info" texto={r.acao} />,
              },
              {
                chave: "entidade",
                titulo: "Entidade",
                renderizar: (r) => (r.entidade_id ? `${r.entidade} #${r.entidade_id}` : r.entidade),
              },
              {
                chave: "usuario",
                titulo: "Usuário ID",
                numerica: true,
                renderizar: (r) => r.usuario_id ?? "Sistema",
              },
              {
                chave: "hash",
                titulo: "Hash",
                renderizar: (r) => <code>{r.hash.slice(0, 12)}</code>,
              },
              {
                chave: "detalhes",
                titulo: "Detalhes",
                renderizar: (r) => (
                  <Botao tamanho="sm" onClick={() => setDetalhe(r)}>
                    Inspecionar
                  </Botao>
                ),
              },
            ]}
          />

          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 12 }}>
            <span className="texto-apoio">
              Página {pagina} · {total} {total === 1 ? "registro" : "registros"}
            </span>
            <div className="lista-acoes">
              <Botao tamanho="sm" disabled={pagina <= 1} onClick={() => void carregar(pagina - 1)}>
                Anterior
              </Botao>
              <Botao
                tamanho="sm"
                disabled={pagina * 25 >= total}
                onClick={() => void carregar(pagina + 1)}
              >
                Próxima
              </Botao>
            </div>
          </div>
        </>
      )}

      <Drawer
        aberto={Boolean(detalhe)}
        titulo="Detalhes do evento de auditoria"
        onFechar={() => setDetalhe(null)}
      >
        {detalhe ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <strong>Hash encadeado:</strong>
              <pre className="admin-auditoria-json">{detalhe.hash}</pre>
            </div>
            <div>
              <strong>Hash anterior:</strong>
              <pre className="admin-auditoria-json">{detalhe.hash_anterior}</pre>
            </div>
            <div>
              <strong>Antes:</strong>
              <pre className="admin-auditoria-json">
                {JSON.stringify(detalhe.antes ?? null, null, 2)}
              </pre>
            </div>
            <div>
              <strong>Depois:</strong>
              <pre className="admin-auditoria-json">
                {JSON.stringify(detalhe.depois ?? null, null, 2)}
              </pre>
            </div>
          </div>
        ) : null}
      </Drawer>
    </section>
  );
}
