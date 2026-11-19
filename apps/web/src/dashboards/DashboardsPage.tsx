import { formatarPontosBase, formatarReais } from "@pinciara/shared";
import { useCallback, useEffect, useState } from "react";
import { ErroApiCliente, type RespostaSessao } from "../api/cliente.js";
import { CartaoKpi, EstadoTela } from "../design/index.js";
import {
  GraficoCadastrosPendentes,
  GraficoCargaOperacional,
  GraficoCarteiraImoveis,
  GraficoComposicaoFinanceira,
  GraficoDesfechoComercial,
  GraficoFunilComercial,
  GraficoPrevistoAtrasado,
  GraficoSlaComercial,
  GraficoTaxasFinanceiras,
} from "../graficos/index.js";
import {
  type FiltroPeriodoIndicadores,
  type IndicadorAdministrativoResposta,
  type IndicadorComercialResposta,
  type IndicadorFinanceiroResposta,
  obterIndicadoresAdministrativoApi,
  obterIndicadoresComercialApi,
  obterIndicadoresFinanceiroApi,
} from "./indicadoresApi.js";
import { PeriodoSeletor } from "./PeriodoSeletor.js";

type AbaDashboard = "financeiro" | "comercial" | "administrativo";

const ABAS_DASHBOARD: Array<{ id: AbaDashboard; rotulo: string }> = [
  { id: "financeiro", rotulo: "Financeiro" },
  { id: "comercial", rotulo: "Comercial" },
  { id: "administrativo", rotulo: "Administrativo" },
];

export function DashboardsPage({ sessao }: { sessao: RespostaSessao }) {
  const ehGestor = sessao.usuario.perfil === "gestor";
  const [aba, setAba] = useState<AbaDashboard>("financeiro");
  const [filtro, setFiltro] = useState<FiltroPeriodoIndicadores>({
    periodo: "mes",
    comparar: false,
  });

  const [fin, setFin] = useState<IndicadorFinanceiroResposta | null>(null);
  const [com, setCom] = useState<IndicadorComercialResposta | null>(null);
  const [adm, setAdm] = useState<IndicadorAdministrativoResposta | null>(null);
  const [carregando, setCarregando] = useState(ehGestor);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!ehGestor) {
      return;
    }
    setCarregando(true);
    setErro(null);
    try {
      if (aba === "financeiro") {
        setFin(await obterIndicadoresFinanceiroApi(filtro));
      } else if (aba === "comercial") {
        setCom(await obterIndicadoresComercialApi(filtro));
      } else {
        setAdm(await obterIndicadoresAdministrativoApi(filtro));
      }
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar dashboard.");
    } finally {
      setCarregando(false);
    }
  }, [aba, ehGestor, filtro]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  if (!ehGestor) {
    return (
      <EstadoTela
        estado="sem_permissao"
        titulo="Permissão insuficiente"
        explicacao="Os painéis Financeiro, Comercial e Administrativo são restritos ao perfil gestor."
      />
    );
  }

  return (
    <section
      aria-labelledby="titulo-dashboards"
      style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}
    >
      <header className="lista-cabecalho">
        <div>
          <h1 id="titulo-dashboards" className="titulo-pagina" style={{ margin: 0 }}>
            Dashboards
          </h1>
          <p className="texto-apoio">
            Indicadores executivos por área com comparação de períodos, tabela equivalente e
            exportação CSV.
          </p>
        </div>
      </header>

      <div className="tabs" role="tablist" aria-label="Painéis gerenciais">
        {ABAS_DASHBOARD.map((item) => (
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

      <PeriodoSeletor
        filtro={filtro}
        suportaComparar={aba !== "administrativo"}
        onAlterar={setFiltro}
        onAtualizar={() => void carregar()}
      />

      {erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : aba === "financeiro" ? (
        carregando && !fin ? (
          <EstadoTela estado="carregando" titulo="Carregando painel Financeiro..." />
        ) : fin ? (
          <>
            <div className="kpi-grade">
              <CartaoKpi
                titulo="Previsto"
                valor={formatarReais(BigInt(fin.total.previsto_centavos))}
                {...(fin.comparacao
                  ? {
                      variacao: {
                        direcao: "estavel" as const,
                        texto: `Período anterior: ${formatarReais(BigInt(fin.comparacao.total.previsto_centavos))}`,
                      },
                    }
                  : {})}
              />
              <CartaoKpi
                titulo="Recebido"
                valor={formatarReais(BigInt(fin.total.recebido_centavos))}
              />
              <CartaoKpi
                titulo="Atrasado"
                valor={formatarReais(BigInt(fin.total.atrasado_centavos))}
              />
              <CartaoKpi
                titulo="Saldo do razão"
                valor={formatarReais(BigInt(fin.total.saldo_razao_centavos))}
              />
            </div>

            <GraficoPrevistoAtrasado
              categorias={fin.categorias}
              previstoDados={fin.series[0]?.dados ?? []}
              atrasadoDados={fin.series[1]?.dados ?? []}
              carregando={carregando}
            />

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))",
                gap: 16,
              }}
            >
              <GraficoComposicaoFinanceira total={fin.total} carregando={carregando} />
              <GraficoTaxasFinanceiras
                total={fin.total}
                {...(fin.comparacao ? { comparacao: fin.comparacao.total } : {})}
                carregando={carregando}
              />
            </div>
          </>
        ) : null
      ) : aba === "comercial" ? (
        carregando && !com ? (
          <EstadoTela estado="carregando" titulo="Carregando painel Comercial..." />
        ) : com ? (
          <>
            <div className="kpi-grade">
              <CartaoKpi titulo="Leads no período" valor={String(com.total.leads_total)} />
              <CartaoKpi
                titulo="Taxa de conversão"
                valor={formatarPontosBase(com.total.taxa_conversao_pb)}
              />
              <CartaoKpi
                titulo="SLA cumprido"
                valor={formatarPontosBase(com.total.sla_cumprido_pb)}
              />
              <CartaoKpi
                titulo="Follow-ups pendentes"
                valor={String(com.total.followups_pendentes)}
              />
            </div>

            <GraficoFunilComercial
              categorias={com.categorias}
              valores={com.series[0]?.dados ?? []}
              carregando={carregando}
            />

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))",
                gap: 16,
              }}
            >
              <GraficoSlaComercial total={com.total} carregando={carregando} />
              <GraficoDesfechoComercial
                total={com.total}
                {...(com.comparacao ? { comparacao: com.comparacao.total } : {})}
                carregando={carregando}
              />
            </div>
          </>
        ) : null
      ) : carregando && !adm ? (
        <EstadoTela estado="carregando" titulo="Carregando painel Administrativo..." />
      ) : adm ? (
        <>
          <div className="kpi-grade">
            <CartaoKpi titulo="Imóveis ativos" valor={String(adm.total.imoveis_total)} />
            <CartaoKpi
              titulo="Taxa de ocupação"
              valor={formatarPontosBase(adm.total.taxa_ocupacao_pb)}
            />
            <CartaoKpi titulo="Contratos ativos" valor={String(adm.total.contratos_ativos)} />
            <CartaoKpi
              titulo="Seguros a vencer 30d"
              valor={String(adm.total.seguros_a_vencer_30d)}
            />
          </div>

          <GraficoCarteiraImoveis total={adm.total} carregando={carregando} />

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))",
              gap: 16,
            }}
          >
            <GraficoCargaOperacional total={adm.total} carregando={carregando} />
            <GraficoCadastrosPendentes total={adm.total} carregando={carregando} />
          </div>
        </>
      ) : null}
    </section>
  );
}
