import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { ReactNode } from "react";

export interface ColunaTabela<T> {
  chave: string;
  titulo: string;
  numerica?: boolean;
  ordenavel?: boolean;
  renderizar: (linha: T) => ReactNode;
  rodape?: ReactNode;
}

export interface TabelaDadosProps<T> {
  legenda: string;
  linhas: readonly T[];
  obterId: (linha: T) => string | number;
  colunas: readonly ColunaTabela<T>[];
  selecionados?: readonly (string | number)[];
  onMudarSelecao?: (ids: (string | number)[]) => void;
  ordenacao?: { chave: string; direcao: "asc" | "desc" } | null;
  onOrdenar?: (chave: string) => void;
  mostrarRodape?: boolean;
}

export function TabelaDados<T>({
  legenda,
  linhas,
  obterId,
  colunas,
  selecionados,
  onMudarSelecao,
  ordenacao,
  onOrdenar,
  mostrarRodape = false,
}: TabelaDadosProps<T>) {
  const selecionavel = Boolean(selecionados && onMudarSelecao);
  const todosIds = linhas.map(obterId);
  const todosSelecionados =
    selecionavel && todosIds.length > 0 && todosIds.every((id) => selecionados?.includes(id));

  const alternarTodos = () => {
    if (!onMudarSelecao) {
      return;
    }
    onMudarSelecao(todosSelecionados ? [] : todosIds);
  };

  const alternarUm = (id: string | number) => {
    if (!onMudarSelecao || !selecionados) {
      return;
    }
    if (selecionados.includes(id)) {
      onMudarSelecao(selecionados.filter((x) => x !== id));
    } else {
      onMudarSelecao([...selecionados, id]);
    }
  };

  return (
    <section className="tabela-regiao" aria-label={legenda}>
      <table className="data-table">
        <caption className="visually-hidden">{legenda}</caption>
        <thead>
          <tr>
            {selecionavel ? (
              <th scope="col">
                <input
                  type="checkbox"
                  aria-label="Selecionar todas as linhas"
                  checked={todosSelecionados}
                  onChange={alternarTodos}
                />
              </th>
            ) : null}
            {colunas.map((col) => {
              const ativo = ordenacao?.chave === col.chave;
              const ariaSort = ativo
                ? ordenacao?.direcao === "asc"
                  ? "ascending"
                  : "descending"
                : undefined;
              return (
                <th
                  key={col.chave}
                  scope="col"
                  className={col.numerica ? "num" : undefined}
                  aria-sort={col.ordenavel ? (ariaSort ?? "none") : undefined}
                >
                  {col.ordenavel && onOrdenar ? (
                    <button
                      type="button"
                      className="tabela-ordenar"
                      onClick={() => onOrdenar(col.chave)}
                    >
                      <span>{col.titulo}</span>
                      {ativo ? (
                        ordenacao?.direcao === "asc" ? (
                          <ArrowUp size={13} aria-hidden="true" />
                        ) : (
                          <ArrowDown size={13} aria-hidden="true" />
                        )
                      ) : (
                        <ArrowUpDown size={13} aria-hidden="true" />
                      )}
                    </button>
                  ) : (
                    col.titulo
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha) => {
            const id = obterId(linha);
            const marcado = selecionados?.includes(id) ?? false;
            return (
              <tr key={id}>
                {selecionavel ? (
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Selecionar registro ${String(id)}`}
                      checked={marcado}
                      onChange={() => alternarUm(id)}
                    />
                  </td>
                ) : null}
                {colunas.map((col) => (
                  <td
                    key={col.chave}
                    data-label={col.titulo}
                    className={col.numerica ? "num" : undefined}
                  >
                    {col.renderizar(linha)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
        {mostrarRodape ? (
          <tfoot>
            <tr>
              {selecionavel ? <td /> : null}
              {colunas.map((col) => (
                <td key={col.chave} className={col.numerica ? "num" : undefined}>
                  {col.rodape ?? ""}
                </td>
              ))}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </section>
  );
}
