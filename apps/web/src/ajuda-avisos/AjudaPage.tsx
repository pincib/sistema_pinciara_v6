import { formatarPontosBase, formatarReais } from "@pinciara/shared";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Fragment, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../api/cliente.js";
import { formatarDataPtBr } from "../design/formatadores.js";
import {
  Botao,
  CampoForm,
  EstadoTela,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../design/index.js";
import {
  type GuiaAjudaDto,
  marcarBlocoAjudaVistoApi,
  obterGuiaAjudaApi,
} from "./ajudaAvisosApi.js";

const RESPONSAVEL_POR_BLOCO: Record<string, string> = {
  contrato: "Comercial / Administrativo",
  cobranca_prorata: "Financeiro",
  baixa_encargos: "Financeiro",
  razao: "Automático pelo sistema",
  repasse: "Financeiro",
  fechamento: "Gestor / Financeiro",
};

export function AjudaPage() {
  const { notificar } = useToast();
  const [guia, setGuia] = useState<GuiaAjudaDto | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [buscaGlossario, setBuscaGlossario] = useState("");
  const [marcando, setMarcando] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      setGuia(await obterGuiaAjudaApi());
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar o guia.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function marcarVisto(bloco: string) {
    setMarcando(bloco);
    try {
      await marcarBlocoAjudaVistoApi(bloco);
      notificar("sucesso", "Etapa marcada como vista.");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao registrar visualização.",
      );
    } finally {
      setMarcando(null);
    }
  }

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Carregando guia de operação..." />;
  }
  if (erro || !guia) {
    return (
      <EstadoTela
        estado="erro"
        mensagem={erro ?? "Guia de ajuda indisponível."}
        onTentarNovamente={() => void carregar()}
      />
    );
  }

  const buscaLower = buscaGlossario.trim().toLowerCase();
  const termosFiltrados = guia.glossario.filter(
    (g) =>
      !buscaLower ||
      g.titulo.toLowerCase().includes(buscaLower) ||
      g.definicao.toLowerCase().includes(buscaLower),
  );
  const ex = guia.exemplo_numerico;

  return (
    <section
      aria-labelledby="titulo-ajuda"
      style={{ display: "flex", flexDirection: "column", gap: 18, minWidth: 0 }}
    >
      <header className="lista-cabecalho">
        <div>
          <h1 id="titulo-ajuda" className="titulo-pagina" style={{ margin: 0 }}>
            Guia: do contrato ao repasse
          </h1>
        </div>
      </header>

      <section
        className="cartao"
        aria-label="Diagrama das etapas"
        style={{ display: "grid", gap: 12 }}
      >
        <h2 style={{ margin: 0, fontSize: 16 }}>Diagrama do fluxo financeiro e responsável</h2>
        <div
          style={{
            display: "flex",
            alignItems: "stretch",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          {guia.blocos.map((b, i) => (
            <Fragment key={b.bloco}>
              <div
                style={{
                  flex: "1 1 170px",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius)",
                  padding: 12,
                  backgroundColor: "var(--surface-2)",
                  display: "grid",
                  gap: 6,
                }}
              >
                <strong style={{ fontSize: 13 }}>{b.titulo}</strong>
                <span style={{ fontSize: 12, color: "var(--muted)" }}>
                  Responsável: {RESPONSAVEL_POR_BLOCO[b.bloco] ?? "Equipe Pinciara"}
                </span>
                <SeloStatus
                  tom={b.visto ? "ok" : "neutro"}
                  texto={b.visto ? "Visto" : "Pendente"}
                />
              </div>
              {i < guia.blocos.length - 1 ? (
                <div style={{ display: "flex", alignItems: "center", color: "var(--muted)" }}>
                  <ArrowRight size={16} aria-hidden="true" />
                </div>
              ) : null}
            </Fragment>
          ))}
        </div>

        <div style={{ display: "grid", gap: 12, marginTop: 8 }}>
          {guia.blocos.map((b) => (
            <article
              key={b.bloco}
              style={{
                border: "1px solid var(--border)",
                borderRadius: "var(--radius)",
                padding: 14,
                display: "grid",
                gap: 8,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <h3 style={{ margin: 0, fontSize: 15 }}>{b.titulo}</h3>
                  <span style={{ fontSize: 12, color: "var(--muted)" }}>
                    Responsável: {RESPONSAVEL_POR_BLOCO[b.bloco] ?? "Equipe"}
                  </span>
                </div>
                {b.visto ? (
                  <SeloStatus tom="ok" texto="Visualizado" />
                ) : (
                  <Botao
                    tamanho="sm"
                    variante="secundario"
                    icone={<CheckCircle2 size={14} aria-hidden="true" />}
                    disabled={marcando === b.bloco}
                    onClick={() => void marcarVisto(b.bloco)}
                  >
                    Marcar como visto
                  </Botao>
                )}
              </div>
              <p style={{ margin: 0, fontSize: 13 }}>{b.resumo}</p>
              <ul
                style={{ margin: 0, paddingInlineStart: 18, fontSize: 13, color: "var(--muted)" }}
              >
                {b.detalhes.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section
        className="cartao"
        aria-label="Exemplo numérico do fluxo"
        style={{ display: "grid", gap: 12 }}
      >
        <h2 style={{ margin: 0, fontSize: 16 }}>Exemplo prático de cálculo</h2>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: 12,
            fontSize: 13,
          }}
        >
          <div
            style={{
              padding: 12,
              border: "1px solid var(--border)",
              borderRadius: "var(--radius)",
            }}
          >
            <strong>1. Parâmetros e Cobrança</strong>
            <div>Aluguel mensal: {formatarReais(BigInt(ex.entradas.aluguel_mensal_centavos))}</div>
            <div>
              Vigência {ex.entradas.competencia}: {ex.cobranca.dias_vigencia}/{ex.cobranca.dias_mes}{" "}
              dias
            </div>
            <div>Aluguel pro rata: {ex.cobranca.aluguel_pro_rata_formatado}</div>
            <div>
              Condomínio (não repassável): {formatarReais(BigInt(ex.cobranca.condominio_centavos))}
            </div>
            <div>
              <strong>Valor nominal: {ex.cobranca.valor_nominal_formatado}</strong>
            </div>
          </div>

          <div
            style={{
              padding: 12,
              border: "1px solid var(--border)",
              borderRadius: "var(--radius)",
            }}
          >
            <strong>2. Baixa com Atraso</strong>
            <div>
              Vencimento: {formatarDataPtBr(ex.entradas.vencimento)} | Pagamento:{" "}
              {formatarDataPtBr(ex.entradas.data_pagamento)}
            </div>
            <div>Dias em atraso: {ex.baixa.dias_atraso}</div>
            <div>Multa (2%): {ex.baixa.multa_formatada}</div>
            <div>Juros (1% a.m. pro rata): {ex.baixa.juros_formatado}</div>
            <div>
              <strong>Total pago: {ex.baixa.total_pago_formatado}</strong>
            </div>
          </div>

          <div
            style={{
              padding: 12,
              border: "1px solid var(--border)",
              borderRadius: "var(--radius)",
            }}
          >
            <strong>3. Totais de Repasse</strong>
            <div>Base total repassável: {ex.repasse.base_total_formatada}</div>
            <div>
              Taxa adm ({formatarPontosBase(ex.entradas.taxa_adm_pb)}):{" "}
              {ex.repasse.taxa_adm_total_formatada}
            </div>
          </div>
        </div>

        <TabelaDados
          legenda="Rateio das parcelas de repasse entre proprietários"
          linhas={ex.repasse.parcelas}
          obterId={(p) => p.pessoa_id}
          colunas={[
            { chave: "nome", titulo: "Proprietário", renderizar: (p) => p.nome },
            { chave: "tipo", titulo: "Tipo", renderizar: (p) => p.tipo_pessoa },
            {
              chave: "cota",
              titulo: "Cota",
              numerica: true,
              renderizar: (p) => formatarPontosBase(p.cota_pb),
            },
            { chave: "base", titulo: "Base", numerica: true, renderizar: (p) => p.base_formatada },
            {
              chave: "taxa",
              titulo: "Taxa adm.",
              numerica: true,
              renderizar: (p) => p.taxa_adm_formatada,
            },
            { chave: "irrf", titulo: "IRRF", numerica: true, renderizar: (p) => p.irrf_formatado },
            {
              chave: "liquido",
              titulo: "Líquido",
              numerica: true,
              renderizar: (p) => <strong>{p.liquido_formatado}</strong>,
            },
          ]}
        />
      </section>

      <section className="cartao" aria-label="Glossário" style={{ display: "grid", gap: 12 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <h2 style={{ margin: 0, fontSize: 16 }}>Glossário</h2>
          <CampoForm
            rotulo="Filtrar glossário"
            renderControle={({ id }) => (
              <input
                id={id}
                type="search"
                placeholder="Ex.: Caução, IRRF, Razão..."
                value={buscaGlossario}
                onChange={(e) => setBuscaGlossario(e.target.value)}
              />
            )}
          />
        </div>
        {termosFiltrados.length === 0 ? (
          <EstadoTela
            estado="vazio"
            titulo="Nenhum termo corresponde à busca"
            descricao="Limpe o filtro para consultar todo o glossário."
            acao={
              buscaGlossario ? (
                <Botao tamanho="sm" onClick={() => setBuscaGlossario("")}>
                  Limpar busca
                </Botao>
              ) : undefined
            }
          />
        ) : (
          <dl style={{ margin: 0, display: "grid", gap: 10 }}>
            {termosFiltrados.map((item) => (
              <div
                key={item.termo}
                style={{
                  borderBottom: "1px solid var(--border)",
                  paddingBottom: 8,
                }}
              >
                <dt style={{ fontWeight: 600, fontSize: 14 }}>{item.titulo}</dt>
                <dd style={{ margin: "2px 0 0", fontSize: 13, color: "var(--muted)" }}>
                  {item.definicao}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </section>
    </section>
  );
}
