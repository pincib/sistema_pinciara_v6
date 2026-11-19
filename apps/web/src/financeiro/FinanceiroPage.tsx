import { useState } from "react";
import { Link } from "react-router";
import { type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";
import { ComoFunciona } from "../design/index.js";
import "./financeiro.css";
import { CobrancasTab } from "./tabs/CobrancasTab.js";
import { DespesasTab } from "./tabs/DespesasTab.js";
import { GradeMensalTab } from "./tabs/GradeMensalTab.js";
import { InadimplenciaReguaTab } from "./tabs/InadimplenciaReguaTab.js";
import { IrrfFeriadosTab } from "./tabs/IrrfFeriadosTab.js";
import { RazaoFechamentoTab } from "./tabs/RazaoFechamentoTab.js";
import { RepassesTab } from "./tabs/RepassesTab.js";

type AbaFinanceiro =
  | "cobrancas"
  | "repasses"
  | "despesas"
  | "inadimplencia"
  | "razao"
  | "grade"
  | "apoio";

const PASSOS_GUIA_FINANCEIRO = [
  "1. Geração mensal: crie as cobranças da competência (operação idempotente — não duplica).",
  "2. Baixa e encargos: informe a data do pagamento; multa (2%) e juros (1% a.m.) são calculados no servidor.",
  "3. Repasses: baixas geram repasses previstos (5 dias úteis); autorize e registre a transferência.",
  "4. Despesas e régua: lance despesas por imóvel (com recobrança opcional) e gere rascunhos simulados da régua.",
  "5. Grade, razão e fechamento: confira a grade anual, valide o hash do razão e simule antes de fechar o mês.",
] as const;

export function FinanceiroPage({ sessao }: { sessao: RespostaSessao }) {
  const podeEscrever = temPermissaoSessao(sessao, "financeiro", "escrever");
  const ehGestor = sessao.usuario.perfil === "gestor";
  const [aba, setAba] = useState<AbaFinanceiro>("cobrancas");
  const [versaoDados, setVersaoDados] = useState(0);

  const abas: ReadonlyArray<{ id: AbaFinanceiro; rotulo: string }> = [
    { id: "cobrancas", rotulo: "Cobranças e Baixas" },
    { id: "repasses", rotulo: "Repasses" },
    { id: "despesas", rotulo: "Despesas" },
    { id: "inadimplencia", rotulo: "Inadimplência e Régua" },
    { id: "razao", rotulo: "Razão e Fechamento" },
    { id: "grade", rotulo: "Grade mensal" },
    ...(ehGestor ? [{ id: "apoio" as const, rotulo: "IRRF e Feriados" }] : []),
  ];

  const atualizar = () => setVersaoDados((v) => v + 1);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <header className="pagina-cabecalho">
        <div>
          <h1 className="pagina-titulo">Financeiro</h1>
          <p className="pagina-subtitulo">
            Cobranças mensais, baixas, repasses, despesas, inadimplência, razão contábil e grade
            anual.
          </p>
        </div>
        {temPermissaoSessao(sessao, "conciliacao", "ler") ? (
          <Link to="/conciliacao" className="btn btn-secundario">
            Conciliação bancária (CNAB/OFX)
          </Link>
        ) : null}
      </header>

      <ComoFunciona
        chaveArmazenamento="financeiro"
        titulo="Do contrato ao repasse"
        resumo="Resumo operacional das regras financeiras calculadas em centavos no servidor."
        passos={PASSOS_GUIA_FINANCEIRO}
      />

      <div className="tabs" role="tablist" aria-label="Seções do módulo Financeiro">
        {abas.map((item) => (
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

      <div role="tabpanel" key={`${aba}-${versaoDados}`}>
        {aba === "cobrancas" ? (
          <CobrancasTab podeEscrever={podeEscrever} aoMudarDados={atualizar} />
        ) : aba === "repasses" ? (
          <RepassesTab podeEscrever={podeEscrever} aoMudarDados={atualizar} />
        ) : aba === "despesas" ? (
          <DespesasTab podeEscrever={podeEscrever} aoMudarDados={atualizar} />
        ) : aba === "inadimplencia" ? (
          <InadimplenciaReguaTab podeEscrever={podeEscrever} />
        ) : aba === "razao" ? (
          <RazaoFechamentoTab podeEscrever={podeEscrever} ehGestor={ehGestor} />
        ) : aba === "grade" ? (
          <GradeMensalTab podeEscrever={podeEscrever} />
        ) : ehGestor ? (
          <IrrfFeriadosTab />
        ) : null}
      </div>
    </div>
  );
}
