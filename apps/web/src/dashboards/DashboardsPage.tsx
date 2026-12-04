import { formatarPontosBase, formatarReais, perfilTemAcessoTotal } from "@pinciara/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ErroApiCliente, moduloAtivoSessao, type RespostaSessao } from "../api/cliente.js";
import { BarraAbas, CartaoKpi, EstadoTela } from "../design/index.js";
import {
  GraficoAtualizacaoBimestral,
  GraficoCadastrosPendentes,
  GraficoCargaOperacional,
  GraficoCarteiraImoveis,
  GraficoComposicaoFinanceira,
  GraficoDesfechoComercial,
  GraficoFunilComercial,
  GraficoImoveisPorProprietario,
  GraficoPortaisComercial,
  GraficoPrevistoAtrasado,
  GraficoQualidadeContato,
  GraficoSlaComercial,
  GraficoTaxasFinanceiras,
  GraficoTopProprietarios,
} from "../graficos/index.js";
import {
  type FiltroPeriodoIndicadores,
  type IndicadorAdministrativoResposta,
  type IndicadorComercialResposta,
  type IndicadorFinanceiroResposta,
  type IndicadorProprietariosResposta,
  obterIndicadoresAdministrativoApi,
  obterIndicadoresComercialApi,
  obterIndicadoresFinanceiroApi,
  obterIndicadoresProprietariosApi,
} from "./indicadoresApi.js";
import { PeriodoSeletor } from "./PeriodoSeletor.js";

type AbaDashboard = "financeiro" | "comercial" | "administrativo" | "proprietarios";

export function DashboardsPage({ sessao }: { sessao: RespostaSessao }) {
  const ehGestor = sessao.usuario.perfil === "gestor";
  const podeVer = perfilTemAcessoTotal(sessao.usuario.perfil, "indicadores");
  const financeiroAtivo = moduloAtivoSessao(sessao, "financeiro");
  const contratosAtivo = moduloAtivoSessao(sessao, "contratos");
  const operacoesAtivo = moduloAtivoSessao(sessao, "operacoes");

  const abasVisiveis = useMemo<Array<{ id: AbaDashboard; rotulo: string }>>(
    () => [
      ...(financeiroAtivo && ehGestor ? [{ id: "financeiro" as const, rotulo: "Financeiro" }] : []),
      { id: "comercial", rotulo: "Comercial" },
      ...(ehGestor || !(contratosAtivo || operacoesAtivo)
        ? [
            {
              id: "administrativo" as const,
              rotulo: contratosAtivo || operacoesAtivo ? "Administrativo" : "Carteira de Imóveis",
            },
          ]
        : []),
      { id: "proprietarios", rotulo: "Proprietários" },
    ],
    [contratosAtivo, ehGestor, financeiroAtivo, operacoesAtivo],
  );

  const [aba, setAba] = useState<AbaDashboard>(() =>
    financeiroAtivo && ehGestor ? "financeiro" : "comercial",
  );

  useEffect(() => {
    if (!abasVisiveis.some((item) => item.id === aba)) {
      setAba(abasVisiveis[0]?.id ?? "comercial");
    }
  }, [aba, abasVisiveis]);
  const [filtro, setFiltro] = useState<FiltroPeriodoIndicadores>({
    periodo: "mes",
    comparar: false,
  });

  const [fin, setFin] = useState<IndicadorFinanceiroResposta | null>(null);
  const [com, setCom] = useState<IndicadorComercialResposta | null>(null);
  const [adm, setAdm] = useState<IndicadorAdministrativoResposta | null>(null);
  const [prop, setProp] = useState<IndicadorProprietariosResposta | null>(null);
  const [carregando, setCarregando] = useState(podeVer);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!podeVer) {
      return;
    }
    setCarregando(true);
    setErro(null);
    try {
      if (aba === "financeiro" && financeiroAtivo && ehGestor) {
        setFin(await obterIndicadoresFinanceiroApi(filtro));
      } else if (aba === "comercial") {
        setCom(await obterIndicadoresComercialApi(filtro));
      } else if (aba === "proprietarios") {
        setProp(await obterIndicadoresProprietariosApi());
      } else {
        setAdm(await obterIndicadoresAdministrativoApi(filtro));
      }
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar dashboard.");
    } finally {
      setCarregando(false);
    }
  }, [aba, ehGestor, filtro, financeiroAtivo, podeVer]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  if (!podeVer) {
    return (
      <EstadoTela
        estado="sem_permissao"
        titulo="Permissão insuficiente"
        explicacao="Os painéis Financeiro, Comercial e Administrativo são restritos ao seu perfil."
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
        </div>
      </header>

      <BarraAbas
        abas={abasVisiveis}
        ativa={aba}
        rotulo="Painéis gerenciais"
        onMudar={setAba}
        idPrefixo="tab-dash"
      />

      {aba !== "proprietarios" ? (
        <PeriodoSeletor
          filtro={filtro}
          suportaComparar={aba !== "administrativo"}
          onAlterar={setFiltro}
          onAtualizar={() => void carregar()}
        />
      ) : null}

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

            <div className="grade-dashboard">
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

            <div className="grade-dashboard">
              <GraficoSlaComercial total={com.total} carregando={carregando} />
              <GraficoDesfechoComercial
                total={com.total}
                {...(com.comparacao ? { comparacao: com.comparacao.total } : {})}
                carregando={carregando}
              />
              <GraficoPortaisComercial portais={com.portais ?? []} carregando={carregando} />
            </div>
          </>
        ) : null
      ) : aba === "proprietarios" ? (
        carregando && !prop ? (
          <EstadoTela estado="carregando" titulo="Carregando painel de Proprietários..." />
        ) : prop ? (
          <>
            <div className="kpi-grade">
              <CartaoKpi titulo="Proprietários" valor={String(prop.total.proprietarios_total)} />
              <CartaoKpi titulo="Com imóvel ativo" valor={String(prop.total.com_imovel)} />
              <CartaoKpi titulo="Sem imóvel" valor={String(prop.total.sem_imovel)} />
              <CartaoKpi titulo="Cadastros pendentes" valor={String(prop.total.pendentes)} />
            </div>

            <div className="grade-dashboard">
              <GraficoImoveisPorProprietario dados={prop} carregando={carregando} />
              <GraficoQualidadeContato dados={prop} carregando={carregando} />
            </div>

            {prop.bimestral ? (
              <GraficoAtualizacaoBimestral bimestral={prop.bimestral} carregando={carregando} />
            ) : (
              <EstadoTela
                estado="vazio"
                titulo="Nenhum ciclo de atualização bimestral aberto"
                descricao="Abra um ciclo em Negócios para acompanhar os contatos aqui."
              />
            )}

            <GraficoTopProprietarios dados={prop} carregando={carregando} />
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
            {contratosAtivo ? (
              <CartaoKpi titulo="Contratos ativos" valor={String(adm.total.contratos_ativos)} />
            ) : (
              <CartaoKpi titulo="Imóveis pendentes" valor={String(adm.total.imoveis_pendentes)} />
            )}
            {operacoesAtivo ? (
              <CartaoKpi
                titulo="Seguros a vencer 30d"
                valor={String(adm.total.seguros_a_vencer_30d)}
              />
            ) : (
              <CartaoKpi titulo="Pessoas pendentes" valor={String(adm.total.pessoas_pendentes)} />
            )}
          </div>

          {contratosAtivo || operacoesAtivo ? (
            <>
              <GraficoCarteiraImoveis total={adm.total} carregando={carregando} />
              <div className="grade-dashboard">
                <GraficoCargaOperacional total={adm.total} carregando={carregando} />
                <GraficoCadastrosPendentes
                  total={adm.total}
                  incluirContratos={contratosAtivo}
                  carregando={carregando}
                />
              </div>
            </>
          ) : (
            <div className="grade-dashboard">
              <GraficoCarteiraImoveis total={adm.total} carregando={carregando} />
              <GraficoCadastrosPendentes
                total={adm.total}
                incluirContratos={false}
                carregando={carregando}
              />
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
