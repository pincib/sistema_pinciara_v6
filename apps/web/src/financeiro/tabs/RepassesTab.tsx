import {
  dataHojeSaoPaulo,
  formatarReais,
  STATUS_REPASSE,
  type StatusRepasse,
} from "@pinciara/shared";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import { formatarDataPtBr } from "../../design/formatadores.js";
import {
  Botao,
  CampoForm,
  Drawer,
  EstadoTela,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../../design/index.js";
import {
  autorizarRepasseApi,
  listarRepassesApi,
  type RepasseDto,
  transferirRepasseApi,
} from "../financeiroApi.js";

export function RepassesTab({
  podeEscrever,
  aoMudarDados,
}: {
  podeEscrever: boolean;
  aoMudarDados: () => void;
}) {
  const { notificar } = useToast();
  const [statusFiltro, setStatusFiltro] = useState<StatusRepasse | "">("");
  const [competencia, setCompetencia] = useState("");
  const [repasses, setRepasses] = useState<RepasseDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [transfAlvo, setTransfAlvo] = useState<RepasseDto | null>(null);
  const [dataTransf, setDataTransf] = useState(dataHojeSaoPaulo());
  const [obsTransf, setObsTransf] = useState("");

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const res = await listarRepassesApi({
        status: statusFiltro,
        competencia: competencia.trim() || undefined,
      });
      setRepasses(res.dados);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar repasses.");
    } finally {
      setCarregando(false);
    }
  }, [statusFiltro, competencia]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function autorizar(id: number) {
    try {
      await autorizarRepasseApi(id);
      notificar("sucesso", "Repasse autorizado.");
      await carregar();
      aoMudarDados();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao autorizar repasse.",
      );
    }
  }

  async function transferir(e: FormEvent) {
    e.preventDefault();
    if (!transfAlvo) {
      return;
    }
    try {
      await transferirRepasseApi(transfAlvo.id, {
        data_transferencia: dataTransf,
        ...(obsTransf.trim() ? { observacoes: obsTransf.trim() } : {}),
      });
      notificar("sucesso", "Repasse marcado como transferido.");
      setTransfAlvo(null);
      setObsTransf("");
      await carregar();
      aoMudarDados();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao transferir repasse.",
      );
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div
        className="cartao"
        style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}
      >
        <CampoForm
          rotulo="Competência"
          renderControle={({ id }) => (
            <input
              id={id}
              type="text"
              value={competencia}
              onChange={(e) => setCompetencia(e.target.value)}
              placeholder="2026-11"
            />
          )}
        />
        <CampoForm
          rotulo="Status"
          renderControle={({ id }) => (
            <select
              id={id}
              value={statusFiltro}
              onChange={(e) => setStatusFiltro(e.target.value as StatusRepasse | "")}
            >
              <option value="">Todos</option>
              {STATUS_REPASSE.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          )}
        />
      </div>

      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando repasses..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : repasses.length === 0 ? (
        <EstadoTela
          estado="vazio"
          titulo="Ainda não há repasses para o filtro selecionado"
          descricao="Repasses previstos são criados na baixa das cobranças."
        />
      ) : (
        <TabelaDados
          legenda="Repasses aos proprietários"
          linhas={repasses}
          obterId={(r) => r.id}
          colunas={[
            {
              chave: "prop",
              titulo: "Proprietário",
              renderizar: (r) => r.proprietario_nome ?? `Pessoa #${r.proprietario_pessoa_id}`,
            },
            { chave: "comp", titulo: "Competência", renderizar: (r) => r.competencia ?? "-" },
            {
              chave: "prev",
              titulo: "Previsto para",
              renderizar: (r) => formatarDataPtBr(r.previsto_para),
            },
            {
              chave: "base",
              titulo: "Base",
              numerica: true,
              renderizar: (r) => formatarReais(BigInt(r.base_centavos)),
            },
            {
              chave: "taxa",
              titulo: "Taxa adm.",
              numerica: true,
              renderizar: (r) => formatarReais(BigInt(r.taxa_administracao_centavos)),
            },
            {
              chave: "irrf",
              titulo: "IRRF",
              numerica: true,
              renderizar: (r) => formatarReais(BigInt(r.irrf_centavos)),
            },
            {
              chave: "liq",
              titulo: "Líquido",
              numerica: true,
              renderizar: (r) => formatarReais(BigInt(r.valor_liquido_centavos)),
            },
            {
              chave: "st",
              titulo: "Status",
              renderizar: (r) => (
                <SeloStatus
                  tom={
                    r.status === "transferido"
                      ? "ok"
                      : r.status === "autorizado"
                        ? "info"
                        : r.status === "cancelado"
                          ? "neutro"
                          : "aviso"
                  }
                  texto={r.status}
                />
              ),
            },
            {
              chave: "acoes",
              titulo: "Ações",
              renderizar: (r) =>
                podeEscrever ? (
                  <div style={{ display: "flex", gap: 8 }}>
                    {r.status === "previsto" ? (
                      <Botao
                        tamanho="sm"
                        variante="secundario"
                        onClick={() => void autorizar(r.id)}
                      >
                        Autorizar
                      </Botao>
                    ) : null}
                    {r.status === "autorizado" ? (
                      <Botao tamanho="sm" onClick={() => setTransfAlvo(r)}>
                        Transferir
                      </Botao>
                    ) : null}
                  </div>
                ) : (
                  "-"
                ),
            },
          ]}
        />
      )}

      <Drawer
        aberto={transfAlvo !== null}
        titulo="Registrar transferência de repasse"
        onFechar={() => setTransfAlvo(null)}
      >
        {transfAlvo ? (
          <form onSubmit={(e) => void transferir(e)} style={{ display: "grid", gap: 12 }}>
            <p style={{ margin: 0, fontSize: 13 }}>
              Valor líquido a transferir:{" "}
              <strong>{formatarReais(BigInt(transfAlvo.valor_liquido_centavos))}</strong>
            </p>
            <CampoForm
              rotulo="Data da transferência"
              obrigatorio
              renderControle={({ id, required }) => (
                <input
                  id={id}
                  type="date"
                  value={dataTransf}
                  onChange={(e) => setDataTransf(e.target.value)}
                  required={required}
                />
              )}
            />
            <CampoForm
              rotulo="Observações"
              renderControle={({ id }) => (
                <textarea
                  id={id}
                  rows={2}
                  value={obsTransf}
                  onChange={(e) => setObsTransf(e.target.value)}
                />
              )}
            />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <Botao type="button" variante="secundario" onClick={() => setTransfAlvo(null)}>
                Cancelar
              </Botao>
              <Botao type="submit">Confirmar transferência</Botao>
            </div>
          </form>
        ) : null}
      </Drawer>
    </div>
  );
}
