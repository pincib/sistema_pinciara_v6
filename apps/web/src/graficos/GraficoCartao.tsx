import { Download, Table } from "lucide-react";
import { type ReactElement, useId, useState } from "react";
import { ResponsiveContainer } from "recharts";
import { Botao, EstadoTela, TabelaDados } from "../design/index.js";

export interface ColunaGraficoTabela<T extends Record<string, string | number>> {
  chave: keyof T & string;
  titulo: string;
  numerica?: boolean;
  formatar?: (linha: T) => string;
}

export interface GraficoCartaoProps<T extends Record<string, string | number>> {
  titulo: string;
  subtitulo?: string;
  carregando?: boolean;
  vazio?: boolean;
  mensagemVazio?: string;
  dados: readonly T[];
  colunasTabela: readonly ColunaGraficoTabela<T>[];
  csvNomeArquivo: string;
  altura?: number;
  usarResponsiveContainer?: boolean;
  children: ReactElement;
}

function escaparCelulaCsv(valor: string): string {
  const seguro = /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor;
  const limpo = seguro.replace(/"/g, '""');
  return `"${limpo}"`;
}

function baixarCsv<T extends Record<string, string | number>>(
  nomeArquivo: string,
  colunas: readonly ColunaGraficoTabela<T>[],
  linhas: readonly T[],
) {
  const cabecalho = colunas.map((c) => escaparCelulaCsv(c.titulo)).join(";");
  const corpo = linhas.map((l) =>
    colunas
      .map((c) => escaparCelulaCsv(c.formatar ? c.formatar(l) : String(l[c.chave] ?? "")))
      .join(";"),
  );
  const csv = `\uFEFF${[cabecalho, ...corpo].join("\n")}`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nomeArquivo.endsWith(".csv") ? nomeArquivo : `${nomeArquivo}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function GraficoCartao<T extends Record<string, string | number>>({
  titulo,
  subtitulo,
  carregando = false,
  vazio = false,
  mensagemVazio = "Sem dados para o período selecionado.",
  dados,
  colunasTabela,
  csvNomeArquivo,
  altura = 240,
  usarResponsiveContainer = true,
  children,
}: GraficoCartaoProps<T>) {
  const tituloId = useId();
  const [mostrarTabela, setMostrarTabela] = useState(false);

  return (
    <figure
      className="cartao"
      aria-labelledby={tituloId}
      style={{ margin: 0, display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div>
          <h2 id={tituloId} style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
            {titulo}
          </h2>
          {subtitulo ? (
            <p className="texto-apoio" style={{ marginTop: 2, fontSize: 12 }}>
              {subtitulo}
            </p>
          ) : null}
        </div>
        <div className="lista-acoes">
          <Botao
            tamanho="sm"
            variante="secundario"
            icone={<Table size={14} aria-hidden="true" />}
            aria-expanded={mostrarTabela}
            disabled={carregando || dados.length === 0}
            onClick={() => setMostrarTabela((atual) => !atual)}
          >
            {mostrarTabela ? "Ocultar tabela" : "Ver tabela equivalente"}
          </Botao>
          <Botao
            tamanho="sm"
            variante="secundario"
            icone={<Download size={14} aria-hidden="true" />}
            disabled={carregando || dados.length === 0}
            onClick={() => baixarCsv(csvNomeArquivo, colunasTabela, dados)}
          >
            Exportar CSV
          </Botao>
        </div>
      </div>

      {carregando ? (
        <div aria-busy="true" className="estado-tela" style={{ minHeight: altura }}>
          <div className="esqueleto-bloco esqueleto-pulso" style={{ height: 24, width: "60%" }} />
          <div
            className="esqueleto-bloco esqueleto-pulso"
            style={{ height: altura - 60, width: "100%" }}
          />
        </div>
      ) : vazio || dados.length === 0 ? (
        <EstadoTela estado="vazio" titulo={mensagemVazio} />
      ) : usarResponsiveContainer ? (
        <div style={{ width: "100%", height: altura, minWidth: 0 }}>
          <ResponsiveContainer
            width="100%"
            height="100%"
            initialDimension={{ width: 600, height: altura }}
          >
            {children}
          </ResponsiveContainer>
        </div>
      ) : (
        <div style={{ width: "100%", minHeight: altura, minWidth: 0 }}>{children}</div>
      )}

      {mostrarTabela && !carregando && dados.length > 0 ? (
        <TabelaDados
          legenda={`Tabela equivalente: ${titulo}`}
          linhas={dados as T[]}
          obterId={(linha) => `${tituloId}-${dados.indexOf(linha)}`}
          colunas={colunasTabela.map((c) => ({
            chave: c.chave,
            titulo: c.titulo,
            ...(c.numerica ? { numerica: true } : {}),
            renderizar: (linha: T) =>
              c.formatar ? c.formatar(linha) : String(linha[c.chave] ?? ""),
          }))}
        />
      ) : null}
    </figure>
  );
}
