import {
  CATEGORIAS_DESPESA,
  type CategoriaDespesa,
  converterReaisParaCentavos,
  dataHojeSaoPaulo,
  formatarReais,
  STATUS_DESPESA,
  type StatusDespesa,
} from "@pinciara/shared";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import { type ImovelDto, listarImoveisApi } from "../../cadastros/cadastrosApi.js";
import { formatarDataPtBr } from "../../design/formatadores.js";
import {
  Botao,
  CampoForm,
  Drawer,
  EstadoTela,
  FaixaPendencia,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../../design/index.js";
import {
  cancelarDespesaApi,
  criarDespesaApi,
  type DespesaDto,
  gerarDespesasRecorrentesApi,
  listarDespesasApi,
  pagarDespesaApi,
} from "../financeiroApi.js";

export function DespesasTab({
  podeEscrever,
  aoMudarDados,
}: {
  podeEscrever: boolean;
  aoMudarDados: () => void;
}) {
  const { notificar } = useToast();
  const hoje = dataHojeSaoPaulo();
  const [statusFiltro, setStatusFiltro] = useState<StatusDespesa | "">("");
  const [despesas, setDespesas] = useState<DespesaDto[]>([]);
  const [imoveis, setImoveis] = useState<ImovelDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [alertaDuplicidade, setAlertaDuplicidade] = useState<string | null>(null);

  const [drawerNova, setDrawerNova] = useState(false);
  const [recorrente, setRecorrente] = useState(false);
  const [qtdMeses, setQtdMeses] = useState("6");
  const [imovelId, setImovelId] = useState("");
  const [categoria, setCategoria] = useState<CategoriaDespesa>("condominio");
  const [descricao, setDescricao] = useState("");
  const [valorTexto, setValorTexto] = useState("0,00");
  const [vencimento, setVencimento] = useState(hoje);
  const [favorecido, setFavorecido] = useState("");
  const [recobrar, setRecobrar] = useState(false);
  const [contratoId, setContratoId] = useState("");

  const [cancelarAlvo, setCancelarAlvo] = useState<DespesaDto | null>(null);
  const [motivoCancel, setMotivoCancel] = useState("");

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [res, imv] = await Promise.all([
        listarDespesasApi({ status: statusFiltro, pagina: 1 }),
        listarImoveisApi({ limite: 100 }).catch(() => ({ dados: [] as ImovelDto[] })),
      ]);
      setDespesas(res.dados);
      setImoveis(imv.dados);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar despesas.");
    } finally {
      setCarregando(false);
    }
  }, [statusFiltro]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function salvarDespesa(e: FormEvent) {
    e.preventDefault();
    const imvNum = Number.parseInt(imovelId, 10);
    if (!Number.isFinite(imvNum) || imvNum <= 0) {
      notificar("erro", "Selecione o imóvel da despesa.");
      return;
    }
    let valorCentavos: bigint;
    try {
      valorCentavos = converterReaisParaCentavos(valorTexto);
    } catch {
      notificar("erro", "Valor inválido.");
      return;
    }
    if (valorCentavos <= 0n || descricao.trim().length < 2 || favorecido.trim().length < 2) {
      notificar("erro", "Preencha descrição, favorecido e valor positivo.");
      return;
    }
    const contratoIdNum = recobrar ? Number.parseInt(contratoId, 10) : null;
    if (recobrar && (!contratoIdNum || Number.isNaN(contratoIdNum) || contratoIdNum <= 0)) {
      notificar("erro", "Informe o ID do contrato ativo para recobrar do inquilino.");
      return;
    }

    try {
      if (recorrente) {
        const dia = Number.parseInt(vencimento.slice(8, 10), 10) || 10;
        const meses = Number.parseInt(qtdMeses, 10) || 6;
        const res = await gerarDespesasRecorrentesApi({
          imovel_id: imvNum,
          contrato_id: contratoIdNum,
          categoria,
          descricao: descricao.trim(),
          valor_centavos: valorCentavos.toString(),
          competencia_inicio: vencimento.slice(0, 7),
          dia_vencimento: dia,
          quantidade_meses: meses,
          favorecido: favorecido.trim(),
          recobrar,
        });
        const dup = res.geradas.some((d) => d.aviso === "possivel_duplicada");
        if (dup) {
          setAlertaDuplicidade(
            "Possível duplicidade detectada em pelo menos uma parcela recorrente.",
          );
        }
        notificar("sucesso", `${res.geradas.length} despesas recorrentes geradas.`);
      } else {
        const criada = await criarDespesaApi({
          imovel_id: imvNum,
          contrato_id: contratoIdNum,
          categoria,
          descricao: descricao.trim(),
          valor_centavos: valorCentavos.toString(),
          vencimento,
          favorecido: favorecido.trim(),
          recobrar,
        });
        if (criada.aviso === "possivel_duplicada") {
          setAlertaDuplicidade(
            `Possível despesa duplicada (${criada.codigo}): já existe outra igual na competência ${criada.competencia}.`,
          );
          notificar("info", "Despesa salva com aviso de possível despesa duplicada.");
        } else {
          setAlertaDuplicidade(null);
          notificar("sucesso", `Despesa ${criada.codigo} criada.`);
        }
      }
      setDrawerNova(false);
      setDescricao("");
      setValorTexto("0,00");
      setFavorecido("");
      await carregar();
      aoMudarDados();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao salvar despesa.",
      );
    }
  }

  async function pagar(id: number) {
    try {
      await pagarDespesaApi(id, hoje);
      notificar("sucesso", "Despesa marcada como paga.");
      await carregar();
      aoMudarDados();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao pagar despesa.");
    }
  }

  async function confirmarCancelamento(e: FormEvent) {
    e.preventDefault();
    if (!cancelarAlvo || motivoCancel.trim().length < 3) {
      notificar("erro", "Informe um motivo com ao menos 3 caracteres.");
      return;
    }
    try {
      await cancelarDespesaApi(cancelarAlvo.id, motivoCancel.trim());
      notificar("sucesso", "Despesa cancelada.");
      setCancelarAlvo(null);
      setMotivoCancel("");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao cancelar despesa.",
      );
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {alertaDuplicidade ? <FaixaPendencia mensagem={alertaDuplicidade} /> : null}

      <div
        className="cartao"
        style={{
          display: "flex",
          gap: 12,
          alignItems: "flex-end",
          flexWrap: "wrap",
          justifyContent: "space-between",
        }}
      >
        <CampoForm
          rotulo="Status"
          renderControle={({ id }) => (
            <select
              id={id}
              value={statusFiltro}
              onChange={(e) => setStatusFiltro(e.target.value as StatusDespesa | "")}
            >
              <option value="">Todos</option>
              {STATUS_DESPESA.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          )}
        />
        {podeEscrever ? <Botao onClick={() => setDrawerNova(true)}>Nova despesa</Botao> : null}
      </div>

      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando despesas..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : despesas.length === 0 ? (
        <EstadoTela
          estado="vazio"
          titulo="Nenhuma despesa lançada"
          descricao="Cadastre uma despesa vinculada a um imóvel."
        />
      ) : (
        <TabelaDados
          legenda="Despesas por imóvel"
          linhas={despesas}
          obterId={(d) => d.id}
          colunas={[
            { chave: "cod", titulo: "Código", renderizar: (d) => d.codigo },
            { chave: "cat", titulo: "Categoria", renderizar: (d) => d.categoria },
            { chave: "desc", titulo: "Descrição", renderizar: (d) => d.descricao },
            { chave: "fav", titulo: "Favorecido", renderizar: (d) => d.favorecido },
            {
              chave: "venc",
              titulo: "Vencimento",
              renderizar: (d) => formatarDataPtBr(d.vencimento),
            },
            {
              chave: "val",
              titulo: "Valor",
              numerica: true,
              renderizar: (d) => formatarReais(BigInt(d.valor_centavos)),
            },
            {
              chave: "st",
              titulo: "Status",
              renderizar: (d) => (
                <SeloStatus
                  tom={d.status === "paga" ? "ok" : d.status === "cancelada" ? "neutro" : "aviso"}
                  texto={d.status}
                />
              ),
            },
            {
              chave: "acoes",
              titulo: "Ações",
              renderizar: (d) =>
                podeEscrever && d.status === "aberta" ? (
                  <div style={{ display: "flex", gap: 8 }}>
                    <Botao tamanho="sm" onClick={() => void pagar(d.id)}>
                      Pagar
                    </Botao>
                    <Botao tamanho="sm" variante="perigo" onClick={() => setCancelarAlvo(d)}>
                      Cancelar
                    </Botao>
                  </div>
                ) : (
                  "-"
                ),
            },
          ]}
        />
      )}

      <Drawer aberto={drawerNova} titulo="Nova despesa" onFechar={() => setDrawerNova(false)}>
        <form onSubmit={(e) => void salvarDespesa(e)} style={{ display: "grid", gap: 12 }}>
          <CampoForm
            rotulo="Imóvel"
            obrigatorio
            renderControle={({ id, required }) => (
              <select
                id={id}
                value={imovelId}
                onChange={(e) => setImovelId(e.target.value)}
                required={required}
              >
                <option value="">Selecione...</option>
                {imoveis.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.codigo} · {i.logradouro}, {i.numero}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Categoria"
            obrigatorio
            renderControle={({ id }) => (
              <select
                id={id}
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as CategoriaDespesa)}
              >
                {CATEGORIAS_DESPESA.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Descrição"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Valor (R$)"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={valorTexto}
                onChange={(e) => setValorTexto(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Vencimento"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="date"
                value={vencimento}
                onChange={(e) => setVencimento(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Favorecido"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={favorecido}
                onChange={(e) => setFavorecido(e.target.value)}
                required={required}
              />
            )}
          />
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
            <input
              type="checkbox"
              checked={recobrar}
              onChange={(e) => setRecobrar(e.target.checked)}
            />
            <span>Recobrar do inquilino na cobrança do mês</span>
          </label>
          {recobrar ? (
            <CampoForm
              rotulo="Contrato ativo (ID)"
              obrigatorio
              renderControle={({ id, required }) => (
                <input
                  id={id}
                  type="number"
                  min={1}
                  value={contratoId}
                  onChange={(e) => setContratoId(e.target.value)}
                  required={required}
                />
              )}
            />
          ) : null}
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
            <input
              type="checkbox"
              checked={recorrente}
              onChange={(e) => setRecorrente(e.target.checked)}
            />
            <span>Gerar despesa recorrente mensalmente</span>
          </label>
          {recorrente ? (
            <CampoForm
              rotulo="Quantidade de meses"
              renderControle={({ id }) => (
                <input
                  id={id}
                  type="number"
                  min={2}
                  max={24}
                  value={qtdMeses}
                  onChange={(e) => setQtdMeses(e.target.value)}
                />
              )}
            />
          ) : null}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setDrawerNova(false)}>
              Cancelar
            </Botao>
            <Botao type="submit">Salvar despesa</Botao>
          </div>
        </form>
      </Drawer>

      <Drawer
        aberto={cancelarAlvo !== null}
        titulo="Cancelar despesa"
        onFechar={() => setCancelarAlvo(null)}
      >
        <form onSubmit={(e) => void confirmarCancelamento(e)} style={{ display: "grid", gap: 12 }}>
          <CampoForm
            rotulo="Motivo do cancelamento"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={motivoCancel}
                onChange={(e) => setMotivoCancel(e.target.value)}
                required={required}
              />
            )}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setCancelarAlvo(null)}>
              Voltar
            </Botao>
            <Botao type="submit" variante="perigo">
              Confirmar cancelamento
            </Botao>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
