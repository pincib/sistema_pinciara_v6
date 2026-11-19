import { dataHojeSaoPaulo, formatarReais, MARCAS_GRADE, type MarcaGrade } from "@pinciara/shared";
import { useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import { CampoForm, EstadoTela, SeloStatus, useToast } from "../../design/index.js";
import { type LinhaGradeDto, obterGradeMensalApi, salvarMarcaGradeApi } from "../financeiroApi.js";

const MESES_SIGLA = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
] as const;

export function GradeMensalTab({ podeEscrever }: { podeEscrever: boolean }) {
  const { notificar } = useToast();
  const anoAtual = Number.parseInt(dataHojeSaoPaulo().slice(0, 4), 10);
  const [ano, setAno] = useState(anoAtual);
  const [linhas, setLinhas] = useState<LinhaGradeDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const res = await obterGradeMensalApi(ano);
      setLinhas(res.linhas);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar grade mensal.");
    } finally {
      setCarregando(false);
    }
  }, [ano]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function alterarMarca(contratoId: number, competencia: string, valor: string) {
    const marca = valor === "" ? null : (valor as MarcaGrade);
    try {
      await salvarMarcaGradeApi({ contrato_id: contratoId, competencia, marca });
      notificar("sucesso", `Marca atualizada para ${competencia}.`);
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao salvar marca.");
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div
        className="cartao"
        style={{
          display: "flex",
          gap: 12,
          alignItems: "flex-end",
          justifyContent: "space-between",
          flexWrap: "wrap",
        }}
      >
        <CampoForm
          rotulo="Ano"
          renderControle={({ id }) => (
            <input
              id={id}
              type="number"
              min={2020}
              max={2040}
              value={ano}
              onChange={(e) => {
                const n = Number.parseInt(e.target.value, 10);
                if (Number.isFinite(n)) {
                  setAno(n);
                }
              }}
            />
          )}
        />
        <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>
          Células com cobrança são somente leitura; células vigentes sem cobrança aceitam PROP, NT
          ou DAP.
        </p>
      </div>

      {carregando ? (
        <EstadoTela estado="carregando" titulo="Montando grade mensal..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : linhas.length === 0 ? (
        <EstadoTela
          estado="vazio"
          titulo="Nenhum contrato no ano"
          descricao="Não há contratos ativos ou vigentes neste exercício."
        />
      ) : (
        <div className="fin-grade-wrap">
          <table className="fin-grade-tabela">
            <thead>
              <tr>
                <th>Contrato / Inquilino</th>
                {MESES_SIGLA.map((sigla) => (
                  <th key={sigla}>{sigla}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhas.map((linha) => (
                <tr key={linha.contrato_id}>
                  <td>
                    <div>
                      <strong>{linha.contrato_codigo}</strong> ({linha.imovel_codigo})
                    </div>
                    <div style={{ fontSize: 11, color: "var(--muted)" }}>
                      {linha.inquilino_principal ?? "-"}
                    </div>
                  </td>
                  {linha.meses.map((celula) => {
                    const editavel =
                      podeEscrever && celula.cobranca_id === null && celula.vigente_no_mes;
                    return (
                      <td key={celula.competencia}>
                        {editavel ? (
                          <select
                            className="fin-grade-select"
                            aria-label={`Marca ${linha.contrato_codigo} ${celula.competencia}`}
                            value={celula.marca_manual ?? ""}
                            onChange={(e) =>
                              void alterarMarca(
                                linha.contrato_id,
                                celula.competencia,
                                e.target.value,
                              )
                            }
                          >
                            <option value="">-</option>
                            {MARCAS_GRADE.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            title={
                              celula.valor_nominal_centavos
                                ? formatarReais(BigInt(celula.valor_nominal_centavos))
                                : undefined
                            }
                          >
                            <SeloStatus
                              tom={
                                celula.status === "PG"
                                  ? "ok"
                                  : celula.status === "atrasado"
                                    ? "erro"
                                    : celula.status === "aberto"
                                      ? "aviso"
                                      : "neutro"
                              }
                              texto={celula.status}
                            />
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
