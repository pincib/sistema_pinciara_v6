import { useState } from "react";
import { type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";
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
    <div style={{ display: "grid", gap: 16 }}>
      <header className="pagina-cabecalho">
        <div>
          <h1 className="pagina-titulo">Produtividade</h1>
          <p className="pagina-subtitulo">
            Kanban de tarefas, agenda semanal/mensal/diária com feed ICS, notas em árvore Tiptap e
            tabelas dinâmicas.
          </p>
        </div>
      </header>

      <div className="tabs" role="tablist" aria-label="Seções de Produtividade">
        {ABAS_PRODUTIVIDADE.map((item) => (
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
        {aba === "kanban" ? (
          <KanbanTarefasTab podeEscrever={podeEscrever} />
        ) : aba === "agenda" ? (
          <AgendaTab podeEscrever={podeEscrever} />
        ) : aba === "notas" ? (
          <NotasTab podeEscrever={podeEscrever} />
        ) : (
          <TabelasLivresTab podeEscrever={podeEscrever} />
        )}
      </div>
    </div>
  );
}
