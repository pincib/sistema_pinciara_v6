import { useState } from "react";
import { type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";
import { BarraAbas } from "../design/index.js";
import { AgendaTab } from "./tabs/AgendaTab.js";
import { KanbanTarefasTab } from "./tabs/KanbanTarefasTab.js";
import { NotasTab } from "./tabs/NotasTab.js";
import { TabelasLivresTab } from "./tabs/TabelasLivresTab.js";

const ABAS_PRODUTIVIDADE = [
  { id: "kanban", rotulo: "Kanban de tarefas" },
  { id: "agenda", rotulo: "Agenda" },
  { id: "notas", rotulo: "Notas em blocos" },
  { id: "tabelas", rotulo: "Tabelas livres" },
] as const;

type AbaProdutividade = (typeof ABAS_PRODUTIVIDADE)[number]["id"];

export function ProdutividadePage({ sessao }: { sessao: RespostaSessao }) {
  const podeEscrever = temPermissaoSessao(sessao, "produtividade", "escrever");
  const [aba, setAba] = useState<AbaProdutividade>("kanban");

  return (
    <div className="pagina-stack">
      <header className="lista-cabecalho">
        <div>
          <h1 className="titulo-pagina">Produtividade</h1>
        </div>
      </header>

      <BarraAbas
        abas={ABAS_PRODUTIVIDADE}
        ativa={aba}
        rotulo="Seções de Produtividade"
        onMudar={setAba}
        idPrefixo="tab-prod"
      />

      <div role="tabpanel" aria-labelledby={`tab-prod-${aba}`}>
        {aba === "kanban" ? (
          <KanbanTarefasTab podeEscrever={podeEscrever} usuarioId={sessao.usuario.id} />
        ) : aba === "agenda" ? (
          <AgendaTab
            podeEscrever={podeEscrever}
            usuarioId={sessao.usuario.id}
            onAbrirTarefa={(quadroId) => {
              try {
                window.localStorage.setItem("pinciara:kanban:ultimoQuadroId", String(quadroId));
              } catch {
                // ignore storage errors
              }
              setAba("kanban");
            }}
          />
        ) : aba === "notas" ? (
          <NotasTab podeEscrever={podeEscrever} />
        ) : (
          <TabelasLivresTab podeEscrever={podeEscrever} />
        )}
      </div>
    </div>
  );
}
