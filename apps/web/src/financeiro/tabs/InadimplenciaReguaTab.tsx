import { ETAPAS_REGUA, type EtapaRegua, formatarReais } from "@pinciara/shared";
import { useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import { formatarDataPtBr } from "../../design/formatadores.js";
import {
  Botao,
  CampoForm,
  EstadoTela,
  FaixaPendencia,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../../design/index.js";
import {
  executarReguaApi,
  type InadimplenciaRespostaDto,
  listarSimulacoesReguaApi,
  obterInadimplenciaApi,
  type SimulacaoReguaItemDto,
} from "../financeiroApi.js";

export function InadimplenciaReguaTab({ podeEscrever }: { podeEscrever: boolean }) {
  const { notificar } = useToast();
  const [inadimplencia, setInadimplencia] = useState<InadimplenciaRespostaDto | null>(null);
  const [etapaFiltro, setEtapaFiltro] = useState<EtapaRegua | "">("");
  const [simulacoes, setSimulacoes] = useState<SimulacaoReguaItemDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [inadRes, regRes] = await Promise.all([
        obterInadimplenciaApi(),
        listarSimulacoesReguaApi({ etapa: etapaFiltro }),
      ]);
      setInadimplencia(inadRes);
      setSimulacoes(regRes.dados);
    } catch (causa) {
      setErro(
        causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar inadimplência e régua.",
      );
    } finally {
      setCarregando(false);
    }
  }, [etapaFiltro]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function gerarSimulacoes() {
    try {
      const res = await executarReguaApi({});
      notificar(
        "sucesso",
        `Régua executada (status simulado): ${res.geradas} rascunho(s) gerado(s).`,
      );
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao executar régua.",
      );
    }
  }

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Calculando faixas de atraso..." />;
  }
  if (erro || !inadimplencia) {
    return (
      <EstadoTela
        estado="erro"
        mensagem={erro ?? "Falha ao carregar inadimplência"}
        onTentarNovamente={() => void carregar()}
      />
    );
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section aria-label="Faixas de inadimplência">
        <div className="fin-faixas-grid">
          {inadimplencia.faixas.map((f) => (
            <div key={f.faixa} className="fin-faixa-card">
              <span style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600 }}>
                {f.faixa} dias
              </span>
              <strong className="num" style={{ fontSize: 18 }}>
                {formatarReais(BigInt(f.total_com_encargos_centavos))}
              </strong>
              <span style={{ fontSize: 12, color: "var(--muted)" }}>
                {f.quantidade} cobrança(s) — nominal{" "}
                {formatarReais(BigInt(f.valor_nominal_centavos))}
              </span>
            </div>
          ))}
        </div>
      </section>

      {inadimplencia.itens.length > 0 ? (
        <TabelaDados
          legenda="Cobranças em atraso por faixa"
          linhas={inadimplencia.itens}
          obterId={(i) => i.cobranca_id}
          colunas={[
            { chave: "ct", titulo: "Contrato", renderizar: (i) => i.contrato_codigo },
            { chave: "imv", titulo: "Imóvel", renderizar: (i) => i.imovel_codigo },
            {
              chave: "venc",
              titulo: "Vencimento",
              renderizar: (i) => formatarDataPtBr(i.vencimento_efetivo),
            },
            {
              chave: "dias",
              titulo: "Atraso",
              numerica: true,
              renderizar: (i) => `${i.dias_atraso} d (${i.faixa})`,
            },
            {
              chave: "nom",
              titulo: "Nominal",
              numerica: true,
              renderizar: (i) => formatarReais(BigInt(i.valor_nominal_centavos)),
            },
            {
              chave: "tot",
              titulo: "Atualizado",
              numerica: true,
              renderizar: (i) => formatarReais(BigInt(i.total_atualizado_centavos)),
            },
          ]}
        />
      ) : (
        <EstadoTela
          estado="vazio"
          titulo="Sem inadimplência na data"
          descricao="Nenhuma cobrança vencida em aberto."
        />
      )}

      <section className="cartao" style={{ display: "grid", gap: 12 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <h3 style={{ margin: 0, fontSize: 15 }}>Régua de cobrança (rascunhos simulados)</h3>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
            <CampoForm
              rotulo="Etapa"
              renderControle={({ id }) => (
                <select
                  id={id}
                  value={etapaFiltro}
                  onChange={(e) => setEtapaFiltro(e.target.value as EtapaRegua | "")}
                >
                  <option value="">Todas</option>
                  {ETAPAS_REGUA.map((et) => (
                    <option key={et} value={et}>
                      {et}
                    </option>
                  ))}
                </select>
              )}
            />
            {podeEscrever ? (
              <Botao onClick={() => void gerarSimulacoes()}>Gerar rascunhos da régua</Botao>
            ) : null}
          </div>
        </div>

        <FaixaPendencia mensagem="Modo simulação local ativo: os registros abaixo ficam com status simulado, sem disparo externo por WhatsApp ou e-mail." />

        {simulacoes.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>
            Nenhuma notificação simulada registrada até o momento.
          </p>
        ) : (
          <TabelaDados
            legenda="Simulações da régua de cobrança"
            linhas={simulacoes}
            obterId={(s) => s.id}
            colunas={[
              { chave: "etapa", titulo: "Etapa", renderizar: (s) => s.etapa },
              { chave: "comp", titulo: "Competência", renderizar: (s) => s.competencia },
              { chave: "texto", titulo: "Texto gerado", renderizar: (s) => s.texto },
              {
                chave: "st",
                titulo: "Status",
                renderizar: (s) => <SeloStatus tom="info" texto={s.status} />,
              },
            ]}
          />
        )}
      </section>
    </div>
  );
}
