import { useState } from "react";
import { type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";
import { ManutencoesTab } from "./tabs/ManutencoesTab.js";
import { SegurosTab } from "./tabs/SegurosTab.js";
import { TributosTab } from "./tabs/TributosTab.js";
import { TrocasTab } from "./tabs/TrocasTab.js";
import { VistoriasTab } from "./tabs/VistoriasTab.js";

const ABAS_OPERACOES = [
  { id: "manutencoes", rotulo: "Manutenção" },
  { id: "vistorias", rotulo: "Vistorias" },
  { id: "seguros", rotulo: "Seguros" },
  { id: "tributos", rotulo: "Tributos" },
  { id: "trocas", rotulo: "Trocas de titularidade" },
] as const;

type AbaOperacoes = (typeof ABAS_OPERACOES)[number]["id"];

export function OperacoesPage({ sessao }: { sessao: RespostaSessao }) {
  const podeEscrever = temPermissaoSessao(sessao, "operacoes", "escrever");
  const [aba, setAba] = useState<AbaOperacoes>("manutencoes");

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <header className="pagina-cabecalho">
        <div>
          <h1 className="pagina-titulo">Operações</h1>
          <p className="pagina-subtitulo">
            Manutenções com teto de aprovação, vistorias com prazo de 5 dias, seguros D-30, tributos
            e trocas de titularidade.
          </p>
        </div>
      </header>

      <div className="tabs" role="tablist" aria-label="Seções de Operações">
        {ABAS_OPERACOES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={aba === item.id}
            className={aba === item.id ? "tab-btn tab-btn-ativa" : "tab-btn"}
            onClick={() => setAba(item.id)}
          >
            {item.rotulo}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {aba === "manutencoes" ? (
          <ManutencoesTab podeEscrever={podeEscrever} />
        ) : aba === "vistorias" ? (
          <VistoriasTab podeEscrever={podeEscrever} />
        ) : aba === "seguros" ? (
          <SegurosTab podeEscrever={podeEscrever} />
        ) : aba === "tributos" ? (
          <TributosTab podeEscrever={podeEscrever} />
        ) : (
          <TrocasTab podeEscrever={podeEscrever} />
        )}
      </div>
    </div>
  );
}
