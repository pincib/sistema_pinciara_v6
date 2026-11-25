import { formatarPontosBase, formatarReais, perfilTemAcessoTotal } from "@pinciara/shared";
import { CheckCircle2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { ErroApiCliente, moduloAtivoSessao, type RespostaSessao } from "../api/cliente.js";
import { formatarDataHoraPtBr, formatarDataPtBr } from "../design/formatadores.js";
import { CartaoKpi, EstadoTela } from "../design/index.js";
import {
  GraficoCadastrosPendentes,
  GraficoCargaOperacional,
  GraficoCarteiraImoveis,
  GraficoFunilComercial,
  GraficoPrevistoAtrasado,
  GraficoTaxasFinanceiras,
} from "../graficos/index.js";
import {
  type FiltroPeriodoIndicadores,
  type IndicadorInicioResposta,
  obterIndicadoresInicioApi,
} from "./indicadoresApi.js";
import { PeriodoSeletor } from "./PeriodoSeletor.js";

function ehRespostaInicioValida(v: unknown): v is IndicadorInicioResposta {
  return Boolean(v && typeof v === "object" && "perfil" in v);
}

export function InicioPage({ sessao }: { sessao: RespostaSessao }) {
  const indicadoresAtivo = moduloAtivoSessao(sessao, "indicadores");
  const financeiroAtivo = moduloAtivoSessao(sessao, "financeiro");
  const contratosAtivo = moduloAtivoSessao(sessao, "contratos");
  const operacoesAtivo = moduloAtivoSessao(sessao, "operacoes");
  const [filtro, setFiltro] = useState<FiltroPeriodoIndicadores>({ periodo: "mes" });
  const [dados, setDados] = useState<IndicadorInicioResposta | null>(null);
  const [carregando, setCarregando] = useState(indicadoresAtivo);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!indicadoresAtivo) {
      setCarregando(false);
      return;
    }
    setCarregando(true);
    setErro(null);
    try {
      const res = await obterIndicadoresInicioApi(filtro);
      setDados(ehRespostaInicioValida(res) ? res : null);
    } catch (causa) {
      setErro(
        causa instanceof ErroApiCliente
          ? causa.message
          : "Erro ao carregar indicadores da tela inicial.",
      );
    } finally {
      setCarregando(false);
    }
  }, [filtro, indicadoresAtivo]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  return (
    <section
      aria-labelledby="titulo-inicio"
      style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}
    >
      <header className="lista-cabecalho">
        <div>
          <h1 id="titulo-inicio" className="titulo-pagina" style={{ margin: 0 }}>
            Bem-vindo, {sessao.usuario.nome}
          </h1>
          <p className="texto-apoio">
            Visão inicial adaptada ao perfil <strong>{sessao.usuario.perfil}</strong>.
          </p>
        </div>
        {perfilTemAcessoTotal(sessao.usuario.perfil, "indicadores") && indicadoresAtivo ? (
          <Link to="/dashboards" className="btn btn-primario">
            Abrir Dashboards completos
          </Link>
        ) : null}
      </header>

      {indicadoresAtivo ? (
        <PeriodoSeletor filtro={filtro} onAlterar={setFiltro} onAtualizar={() => void carregar()} />
      ) : null}

      {erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : carregando && !dados ? (
        <EstadoTela estado="carregando" titulo="Carregando indicadores iniciais..." />
      ) : !dados ? (
        <div className="cartao">
          <div className="selo-ok">
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>Sessão ativa</span>
          </div>
        </div>
      ) : dados.perfil === "gestor" ? (
        <>
          <div className="kpi-grade">
            {financeiroAtivo && dados.total.financeiro ? (
              <>
                <CartaoKpi
                  titulo="Recebido no período"
                  valor={formatarReais(BigInt(dados.total.financeiro.recebido_centavos))}
                />
                <CartaoKpi
                  titulo="Adimplência financeira"
                  valor={formatarPontosBase(dados.total.financeiro.adimplencia_pb)}
                />
              </>
            ) : (
              <>
                <CartaoKpi
                  titulo="Imóveis ativos"
                  valor={String(dados.total.administrativo.imoveis_total)}
                />
                <CartaoKpi
                  titulo="SLA cumprido"
                  valor={formatarPontosBase(dados.total.comercial.sla_cumprido_pb)}
                />
              </>
            )}
            <CartaoKpi
              titulo="Ocupação da carteira"
              valor={formatarPontosBase(dados.total.administrativo.taxa_ocupacao_pb)}
            />
            <CartaoKpi titulo="Leads ativos" valor={String(dados.total.comercial.leads_ativos)} />
          </div>

          {financeiroAtivo && dados.total.financeiro ? (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))",
                gap: 16,
              }}
            >
              <GraficoPrevistoAtrasado
                categorias={dados.categorias}
                previstoDados={(dados.series[0]?.dados ?? []).map(String)}
                atrasadoDados={(dados.series[1]?.dados ?? []).map(String)}
                carregando={carregando}
              />
              <GraficoTaxasFinanceiras total={dados.total.financeiro} carregando={carregando} />
            </div>
          ) : (
            <GraficoFunilComercial
              categorias={dados.categorias}
              valores={(dados.series[0]?.dados ?? []).map(
                (v) => Number.parseInt(String(v), 10) || 0,
              )}
              carregando={carregando}
            />
          )}

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))",
              gap: 16,
            }}
          >
            <GraficoCarteiraImoveis total={dados.total.administrativo} carregando={carregando} />
            <section className="cartao" aria-label="Atividade recente">
              <h2 style={{ margin: "0 0 10px", fontSize: 15, fontWeight: 600 }}>
                Atividade recente
              </h2>
              {dados.atividade_recente.length === 0 ? (
                <p className="texto-apoio" style={{ fontSize: 13 }}>
                  Nenhum evento recente registrado.
                </p>
              ) : (
                <ul
                  style={{
                    margin: 0,
                    paddingInlineStart: 18,
                    fontSize: 13,
                    display: "grid",
                    gap: 6,
                  }}
                >
                  {dados.atividade_recente.map((a) => (
                    <li key={a.id}>
                      {formatarDataHoraPtBr(a.criado_em)} · <strong>{a.acao}</strong> em{" "}
                      {a.entidade} #{a.entidade_id ?? "-"}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      ) : dados.perfil === "financeiro" ? (
        <>
          <div className="kpi-grade">
            <CartaoKpi
              titulo="Previsto"
              valor={formatarReais(BigInt(dados.total.previsto_centavos))}
            />
            <CartaoKpi
              titulo="Recebido"
              valor={formatarReais(BigInt(dados.total.recebido_centavos))}
            />
            <CartaoKpi
              titulo="Atrasado"
              valor={formatarReais(BigInt(dados.total.atrasado_centavos))}
            />
            <CartaoKpi
              titulo="Pontualidade"
              valor={formatarPontosBase(dados.total.pontualidade_pb)}
            />
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))",
              gap: 16,
            }}
          >
            <GraficoPrevistoAtrasado
              categorias={dados.categorias}
              previstoDados={dados.series[0]?.dados ?? []}
              atrasadoDados={dados.series[1]?.dados ?? []}
              carregando={carregando}
            />
            <GraficoTaxasFinanceiras total={dados.total} carregando={carregando} />
          </div>
        </>
      ) : dados.perfil === "comercial" ? (
        <>
          <div className="kpi-grade">
            <CartaoKpi titulo="Leads no período" valor={String(dados.total.leads_total)} />
            <CartaoKpi titulo="Leads ativos" valor={String(dados.total.leads_ativos)} />
            <CartaoKpi
              titulo="SLA cumprido"
              valor={formatarPontosBase(dados.total.sla_cumprido_pb)}
            />
            <CartaoKpi
              titulo="Follow-ups pendentes"
              valor={String(dados.total.followups_pendentes)}
            />
          </div>
          <GraficoFunilComercial
            categorias={dados.categorias}
            valores={dados.series[0]?.dados ?? []}
            carregando={carregando}
          />
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
              gap: 16,
            }}
          >
            <section className="cartao" aria-label="Meus follow-ups">
              <h2 style={{ margin: "0 0 8px", fontSize: 15 }}>Meus follow-ups</h2>
              {dados.meus_followups.length === 0 ? (
                <p className="texto-apoio" style={{ fontSize: 13 }}>
                  Sem follow-ups pendentes.
                </p>
              ) : (
                <ul
                  style={{
                    margin: 0,
                    paddingInlineStart: 18,
                    fontSize: 13,
                    display: "grid",
                    gap: 6,
                  }}
                >
                  {dados.meus_followups.map((f) => (
                    <li key={f.id}>
                      {formatarDataPtBr(f.data_agendada)} ·{" "}
                      <Link to={`/comercial/leads/${f.lead_id}`}>{f.lead_nome}</Link> ({f.tipo})
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="cartao" aria-label="Agenda de hoje">
              <h2 style={{ margin: "0 0 8px", fontSize: 15 }}>Agenda de hoje</h2>
              {dados.agenda_hoje.length === 0 ? (
                <p className="texto-apoio" style={{ fontSize: 13 }}>
                  Nenhum compromisso agendado para hoje.
                </p>
              ) : (
                <ul
                  style={{
                    margin: 0,
                    paddingInlineStart: 18,
                    fontSize: 13,
                    display: "grid",
                    gap: 6,
                  }}
                >
                  {dados.agenda_hoje.map((ev) => (
                    <li key={ev.id}>
                      {formatarDataHoraPtBr(ev.inicio)} · {ev.titulo}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      ) : (
        <>
          <div className="kpi-grade">
            <CartaoKpi titulo="Imóveis ativos" valor={String(dados.total.imoveis_total)} />
            <CartaoKpi
              titulo="Taxa de ocupação"
              valor={formatarPontosBase(dados.total.taxa_ocupacao_pb)}
            />
            {contratosAtivo ? (
              <CartaoKpi
                titulo="Contratos vencendo 60d"
                valor={String(dados.total.contratos_a_vencer_60d)}
              />
            ) : (
              <CartaoKpi titulo="Imóveis pendentes" valor={String(dados.total.imoveis_pendentes)} />
            )}
            {operacoesAtivo ? (
              <CartaoKpi
                titulo="Seguros a vencer 30d"
                valor={String(dados.total.seguros_a_vencer_30d)}
              />
            ) : (
              <CartaoKpi titulo="Pessoas pendentes" valor={String(dados.total.pessoas_pendentes)} />
            )}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))",
              gap: 16,
            }}
          >
            <GraficoCarteiraImoveis total={dados.total} carregando={carregando} />
            {contratosAtivo || operacoesAtivo ? (
              <GraficoCargaOperacional total={dados.total} carregando={carregando} />
            ) : (
              <GraficoCadastrosPendentes
                total={dados.total}
                incluirContratos={false}
                carregando={carregando}
              />
            )}
          </div>
        </>
      )}
    </section>
  );
}
