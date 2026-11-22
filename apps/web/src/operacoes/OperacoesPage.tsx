import { useState } from "react";
import { type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";
import { BarraAbas } from "../design/index.js";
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
    <div className="pagina-stack">
      <header className="lista-cabecalho">
        <div>
          <h1 className="titulo-pagina">Operações</h1>
        </div>
      </header>

      <BarraAbas
        abas={ABAS_OPERACOES}
        ativa={aba}
        rotulo="Seções de Operações"
        onMudar={setAba}
        idPrefixo="tab-op"
      />

      <div role="tabpanel" aria-labelledby={`tab-op-${aba}`}>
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
