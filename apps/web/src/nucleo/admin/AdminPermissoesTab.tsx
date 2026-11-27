import type { AcaoPermissaoSistema, PerfilUsuario } from "@pinciara/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import { Botao, EstadoTela, useToast } from "../../design/index.js";
import {
  type ItemMatrizPermissaoDto,
  type MatrizPermissoesDto,
  obterMatrizPermissoesApi,
  salvarMatrizPermissoesApi,
} from "../nucleoApi.js";

export function AdminPermissoesTab() {
  const { notificar } = useToast();
  const [matriz, setMatriz] = useState<MatrizPermissoesDto | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      setMatriz(await obterMatrizPermissoesApi());
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar permissões.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const modulos = useMemo(() => {
    if (!matriz) {
      return [];
    }
    return [...new Set(matriz.itens.map((i) => i.modulo))];
  }, [matriz]);

  function alternarItem(perfil: PerfilUsuario, modulo: string, acao: AcaoPermissaoSistema): void {
    setMatriz((prev) => {
      if (!prev) {
        return prev;
      }
      const existe = prev.itens.some(
        (i) => i.perfil === perfil && i.modulo === modulo && i.acao === acao,
      );
      const proximos: ItemMatrizPermissaoDto[] = existe
        ? prev.itens.map((i) =>
            i.perfil === perfil && i.modulo === modulo && i.acao === acao
              ? { ...i, permitido: !i.permitido }
              : i,
          )
        : [...prev.itens, { perfil, modulo, acao, permitido: true }];
      return { ...prev, itens: proximos };
    });
  }

  async function salvar(): Promise<void> {
    if (!matriz) {
      return;
    }
    setSalvando(true);
    try {
      await salvarMatrizPermissoesApi(matriz.itens.filter((i) => i.perfil !== "gestor"));
      notificar("sucesso", "Matriz de permissões salva.");
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao salvar matriz.");
    } finally {
      setSalvando(false);
    }
  }

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Carregando matriz..." />;
  }
  if (erro || !matriz) {
    return (
      <EstadoTela
        estado="erro"
        mensagem={erro ?? "Matriz indisponível"}
        onTentarNovamente={() => void carregar()}
      />
    );
  }

  return (
    <section aria-label="Matriz de permissões">
      <div className="lista-cabecalho" style={{ marginBottom: 12 }}>
        <div>
          <h2 className="titulo-pagina" style={{ margin: 0 }}>
            Matriz de permissões
          </h2>
          <p className="texto-apoio">
            Gestores mantêm acesso integral; ajuste as permissões dos demais perfis por módulo.
          </p>
        </div>
        <Botao variante="primario" onClick={() => void salvar()} disabled={salvando}>
          {salvando ? "Salvando..." : "Salvar matriz"}
        </Botao>
      </div>

      <section className="tabela-regiao" aria-label="Tabela da matriz de permissões">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Módulo</th>
              {matriz.perfis.map((perfil) => (
                <th key={perfil} scope="col">
                  {perfil}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {modulos.map((modulo) => (
              <tr key={modulo}>
                <td>
                  <strong>{modulo}</strong>
                </td>
                {matriz.perfis.map((perfil) => (
                  <td key={`${modulo}-${perfil}`}>
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      {matriz.acoes.map((acao) => {
                        const encontrado = matriz.itens.find(
                          (i) => i.perfil === perfil && i.modulo === modulo && i.acao === acao,
                        );
                        const marcado = perfil === "gestor" ? true : Boolean(encontrado?.permitido);
                        return (
                          <label
                            key={acao}
                            style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
                          >
                            <input
                              type="checkbox"
                              checked={marcado}
                              disabled={perfil === "gestor"}
                              aria-label={`${modulo} ${perfil} ${acao}`}
                              onChange={() => alternarItem(perfil, modulo, acao)}
                            />
                            <span>{acao}</span>
                          </label>
                        );
                      })}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </section>
  );
}
