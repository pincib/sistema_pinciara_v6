import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

/**
 * Componentes de visualização inspirados no Bklit UI (MIT License),
 * adaptados aos tokens CSS do tema grafite frio sem dependências extras.
 */

const ESTILO_EIXO = { fill: "var(--muted)", fontSize: 12 };
const ESTILO_TOOLTIP = {
  backgroundColor: "var(--surface)",
  borderColor: "var(--border)",
  color: "var(--text)",
  borderRadius: "var(--radius)",
  fontSize: 12,
};

const PALETA_SERIES = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)"];

export interface ItemPizza {
  rotulo: string;
  valor: number;
  cor?: string;
}

export function GraficoPizza({
  itens,
  altura = 260,
  formatarValor,
}: {
  itens: readonly ItemPizza[];
  altura?: number;
  formatarValor?: (valor: number) => string;
}) {
  const dados = itens.map((item, idx) => ({
    ...item,
    cor: item.cor ?? PALETA_SERIES[idx % PALETA_SERIES.length] ?? "var(--s1)",
  }));

  return (
    <div style={{ width: "100%", height: altura }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={dados}
            dataKey="valor"
            nameKey="rotulo"
            cx="50%"
            cy="50%"
            innerRadius="52%"
            outerRadius="80%"
            paddingAngle={2}
            stroke="var(--surface)"
            strokeWidth={2}
          >
            {dados.map((entry) => (
              <Cell key={entry.rotulo} fill={entry.cor} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={ESTILO_TOOLTIP}
            formatter={(val, name) => [
              formatarValor ? formatarValor(Number(val ?? 0)) : String(val ?? 0),
              String(name ?? ""),
            ]}
          />
          <Legend wrapperStyle={{ fontSize: 12, color: "var(--muted)" }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface SerieArea {
  chave: string;
  rotulo: string;
  cor: string;
}

export function GraficoArea<T extends Record<string, unknown>>({
  dados,
  chaveX,
  series,
  altura = 260,
  formatarTooltip,
}: {
  dados: readonly T[];
  chaveX: keyof T & string;
  series: readonly SerieArea[];
  altura?: number;
  formatarTooltip?: (valor: number, nome: string, linha: T) => string;
}) {
  return (
    <div style={{ width: "100%", height: altura }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={[...dados]}>
          <defs>
            {series.map((s) => (
              <linearGradient key={s.chave} id={`grad-${s.chave}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={s.cor} stopOpacity={0.35} />
                <stop offset="95%" stopColor={s.cor} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis dataKey={chaveX as string} stroke="var(--border)" tick={ESTILO_EIXO} />
          <YAxis stroke="var(--border)" tick={ESTILO_EIXO} />
          <Tooltip
            contentStyle={ESTILO_TOOLTIP}
            formatter={(val, name, item) => {
              const linha = item?.payload as T | undefined;
              if (formatarTooltip && linha) {
                return [
                  formatarTooltip(Number(val ?? 0), String(name ?? ""), linha),
                  String(name ?? ""),
                ];
              }
              return [String(val ?? 0), String(name ?? "")];
            }}
          />
          <Legend wrapperStyle={{ fontSize: 12, color: "var(--muted)" }} />
          {series.map((s) => (
            <Area
              key={s.chave}
              type="monotone"
              dataKey={s.chave}
              name={s.rotulo}
              stroke={s.cor}
              strokeWidth={2}
              fill={`url(#grad-${s.chave})`}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface EtapaFunil {
  rotulo: string;
  valor: number;
  cor?: string;
}

export function GraficoFunil({
  etapas,
  ariaLabel = "Gráfico de funil",
}: {
  etapas: readonly EtapaFunil[];
  ariaLabel?: string;
}) {
  const maximo = Math.max(...etapas.map((e) => e.valor), 1);

  return (
    <ul
      aria-label={ariaLabel}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
        width: "100%",
        padding: "8px 0",
        margin: 0,
        listStyle: "none",
      }}
    >
      {etapas.map((etapa, idx) => {
        const pct = Math.max(8, Math.round((etapa.valor / maximo) * 100));
        const cor = etapa.cor ?? PALETA_SERIES[idx % PALETA_SERIES.length] ?? "var(--s1)";
        const anterior = idx > 0 ? etapas[idx - 1] : undefined;
        const taxa =
          anterior && anterior.valor > 0
            ? `${Math.round((etapa.valor / anterior.valor) * 100)}%`
            : null;

        return (
          <li
            key={etapa.rotulo}
            style={{
              display: "grid",
              gridTemplateColumns: "130px minmax(120px, 1fr) 84px",
              alignItems: "center",
              gap: 12,
              width: "100%",
              fontSize: 12,
            }}
          >
            <span
              style={{
                color: "var(--text)",
                fontWeight: 500,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {etapa.rotulo}
            </span>
            <div
              style={{
                width: "100%",
                height: 26,
                borderRadius: 6,
                backgroundColor: "var(--surface-2)",
                border: "1px solid var(--border)",
                overflow: "hidden",
                display: "flex",
                alignItems: "center",
              }}
            >
              <div
                style={{
                  width: `${pct}%`,
                  height: "100%",
                  backgroundColor: cor,
                  borderRadius: 5,
                  transition: "width 220ms ease",
                }}
              />
            </div>
            <span
              style={{
                textAlign: "right",
                color: "var(--muted)",
                fontVariantNumeric: "tabular-nums",
                whiteSpace: "nowrap",
              }}
            >
              <strong style={{ color: "var(--text)" }}>{etapa.valor}</strong>
              {taxa ? ` (${taxa})` : ""}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export interface CelulaHeatmap {
  linha: string;
  coluna: string;
  valor: number;
}

const TONS_HEAT = [
  "var(--heat-1)",
  "var(--heat-2)",
  "var(--heat-3)",
  "var(--heat-4)",
  "var(--heat-5)",
];

export function GraficoHeatmap({
  linhas,
  colunas,
  celulas,
  ariaLabel = "Mapa de calor",
}: {
  linhas: readonly string[];
  colunas: readonly string[];
  celulas: readonly CelulaHeatmap[];
  ariaLabel?: string;
}) {
  const [ativa, setAtiva] = useState<CelulaHeatmap | null>(null);
  const mapa = new Map(celulas.map((c) => [`${c.linha}::${c.coluna}`, c.valor]));
  const maximo = Math.max(...celulas.map((c) => c.valor), 1);

  return (
    <section aria-label={ariaLabel} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `80px repeat(${colunas.length}, minmax(24px, 1fr))`,
          gap: 4,
          alignItems: "center",
          fontSize: 11,
        }}
      >
        <div />
        {colunas.map((col) => (
          <div key={col} style={{ textAlign: "center", color: "var(--muted)" }}>
            {col}
          </div>
        ))}
        {linhas.map((lin) => (
          <div key={lin} style={{ display: "contents" }}>
            <div style={{ color: "var(--muted)", paddingRight: 6, textAlign: "right" }}>{lin}</div>
            {colunas.map((col) => {
              const valor = mapa.get(`${lin}::${col}`) ?? 0;
              const nivel = Math.min(4, Math.floor((valor / maximo) * 4.99));
              return (
                <button
                  key={`${lin}-${col}`}
                  type="button"
                  title={`${lin} / ${col}: ${valor}`}
                  aria-label={`${lin} ${col}: ${valor}`}
                  onMouseEnter={() => setAtiva({ linha: lin, coluna: col, valor })}
                  onFocus={() => setAtiva({ linha: lin, coluna: col, valor })}
                  onMouseLeave={() => setAtiva(null)}
                  style={{
                    height: 24,
                    border: "1px solid var(--border)",
                    borderRadius: 4,
                    backgroundColor: TONS_HEAT[nivel],
                    cursor: "pointer",
                  }}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div style={{ fontSize: 12, color: "var(--muted)", minHeight: 18 }}>
        {ativa
          ? `${ativa.linha} · ${ativa.coluna}: ${ativa.valor}`
          : "Passe o cursor sobre uma célula para detalhar."}
      </div>
    </section>
  );
}
