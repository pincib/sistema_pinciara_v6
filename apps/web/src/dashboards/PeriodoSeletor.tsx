import type { PeriodoIndicador } from "@pinciara/shared";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { Botao, CampoForm } from "../design/index.js";
import type { FiltroPeriodoIndicadores } from "./indicadoresApi.js";

const OPCOES_PERIODO: Array<{ valor: PeriodoIndicador; rotulo: string }> = [
  { valor: "7d", rotulo: "Últimos 7 dias" },
  { valor: "30d", rotulo: "Últimos 30 dias" },
  { valor: "mes", rotulo: "Mês atual" },
  { valor: "12m", rotulo: "Últimos 12 meses" },
  { valor: "personalizado", rotulo: "Personalizado" },
];

export function PeriodoSeletor({
  filtro,
  suportaComparar = false,
  onAlterar,
  onAtualizar,
}: {
  filtro: FiltroPeriodoIndicadores;
  suportaComparar?: boolean;
  onAlterar: (novo: FiltroPeriodoIndicadores) => void;
  onAtualizar?: () => void;
}) {
  const [inicioLocal, setInicioLocal] = useState(filtro.inicio ?? "");
  const [fimLocal, setFimLocal] = useState(filtro.fim ?? "");

  function alterarPeriodo(valor: PeriodoIndicador) {
    if (valor === "personalizado") {
      onAlterar({
        ...filtro,
        periodo: "personalizado",
        ...(inicioLocal ? { inicio: inicioLocal } : {}),
        ...(fimLocal ? { fim: fimLocal } : {}),
      });
      return;
    }
    onAlterar({
      periodo: valor,
      ...(filtro.comparar !== undefined ? { comparar: filtro.comparar } : {}),
    });
  }

  return (
    <div
      className="cartao"
      style={{
        display: "flex",
        gap: 12,
        alignItems: "flex-end",
        flexWrap: "wrap",
        justifyContent: "space-between",
      }}
    >
      <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
        <CampoForm
          rotulo="Período"
          renderControle={({ id }) => (
            <select
              id={id}
              value={filtro.periodo}
              onChange={(e) => alterarPeriodo(e.target.value as PeriodoIndicador)}
            >
              {OPCOES_PERIODO.map((op) => (
                <option key={op.valor} value={op.valor}>
                  {op.rotulo}
                </option>
              ))}
            </select>
          )}
        />

        {filtro.periodo === "personalizado" ? (
          <>
            <CampoForm
              rotulo="Início"
              renderControle={({ id }) => (
                <input
                  id={id}
                  type="date"
                  value={inicioLocal}
                  onChange={(e) => setInicioLocal(e.target.value)}
                />
              )}
            />
            <CampoForm
              rotulo="Fim"
              renderControle={({ id }) => (
                <input
                  id={id}
                  type="date"
                  value={fimLocal}
                  onChange={(e) => setFimLocal(e.target.value)}
                />
              )}
            />
            <Botao
              tamanho="sm"
              variante="secundario"
              disabled={!inicioLocal || !fimLocal}
              onClick={() =>
                onAlterar({
                  ...filtro,
                  periodo: "personalizado",
                  inicio: inicioLocal,
                  fim: fimLocal,
                })
              }
            >
              Aplicar período
            </Botao>
          </>
        ) : null}

        {suportaComparar ? (
          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: 13,
              paddingBottom: 6,
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={Boolean(filtro.comparar)}
              onChange={(e) => onAlterar({ ...filtro, comparar: e.target.checked })}
            />
            <span>Comparar com período anterior</span>
          </label>
        ) : null}
      </div>

      {onAtualizar ? (
        <Botao
          tamanho="sm"
          variante="secundario"
          icone={<RefreshCw size={14} aria-hidden="true" />}
          onClick={onAtualizar}
        >
          Atualizar
        </Botao>
      ) : null}
    </div>
  );
}
