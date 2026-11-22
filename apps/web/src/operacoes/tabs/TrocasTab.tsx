import {
  CONCESSIONARIAS_TITULARIDADE,
  type ConcessionariaTitularidade,
  ESTADOS_TROCA_TITULARIDADE,
  type EstadoTrocaTitularidade,
} from "@pinciara/shared";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import { type ImovelDto, listarImoveisApi } from "../../cadastros/cadastrosApi.js";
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
  alterarStatusTrocaApi,
  criarTrocaApi,
  listarTrocasApi,
  type TrocaTitularidadeDto,
} from "../operacoesApi.js";

export function TrocasTab({ podeEscrever }: { podeEscrever: boolean }) {
  const { notificar } = useToast();
  const [lista, setLista] = useState<TrocaTitularidadeDto[]>([]);
  const [imoveis, setImoveis] = useState<ImovelDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [drawerNova, setDrawerNova] = useState(false);
  const [imovelId, setImovelId] = useState("");
  const [contratoId, setContratoId] = useState("");
  const [concessionaria, setConcessionaria] = useState<ConcessionariaTitularidade>("luz");
  const [protocolo, setProtocolo] = useState("");

  const [statusAlvo, setStatusAlvo] = useState<TrocaTitularidadeDto | null>(null);
  const [novoEstado, setNovoEstado] = useState<EstadoTrocaTitularidade>("em_andamento");
  const [justificativa, setJustificativa] = useState("");

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [tRes, imvRes] = await Promise.all([
        listarTrocasApi(),
        listarImoveisApi({ limite: 100 }).catch(() => ({ dados: [] as ImovelDto[] })),
      ]);
      setLista(tRes.dados);
      setImoveis(imvRes.dados);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar trocas.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function criarTroca(e: FormEvent) {
    e.preventDefault();
    if (!imovelId || !contratoId) {
      return;
    }
    try {
      await criarTrocaApi({
        imovel_id: Number.parseInt(imovelId, 10),
        contrato_id: Number.parseInt(contratoId, 10),
        concessionaria,
        protocolo: protocolo.trim() || null,
      });
      notificar("sucesso", "Troca de titularidade registrada.");
      setDrawerNova(false);
      setProtocolo("");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao registrar troca.",
      );
    }
  }

  async function salvarEstado(e: FormEvent) {
    e.preventDefault();
    if (!statusAlvo) {
      return;
    }
    if (novoEstado === "indeferida" && justificativa.trim().length < 3) {
      notificar("erro", "Indeferimento exige justificativa com ao menos 3 caracteres.");
      return;
    }
    try {
      await alterarStatusTrocaApi(statusAlvo.id, {
        estado: novoEstado,
        ...(justificativa.trim() ? { justificativa: justificativa.trim() } : {}),
      });
      notificar("sucesso", "Estado da troca atualizado.");
      setStatusAlvo(null);
      setJustificativa("");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao atualizar estado.",
      );
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        {podeEscrever ? (
          <Botao onClick={() => setDrawerNova(true)}>Nova troca de titularidade</Botao>
        ) : null}
      </div>

      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando trocas de titularidade..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : lista.length === 0 ? (
        <EstadoTela
          estado="vazio"
          titulo="Nenhuma troca de titularidade"
          descricao="Cadastre protocolos de luz, água e gás vinculados a imóvel e contrato."
        />
      ) : (
        <TabelaDados
          legenda="Trocas de titularidade"
          linhas={lista}
          obterId={(t) => t.id}
          colunas={[
            { chave: "imv", titulo: "Imóvel", renderizar: (t) => t.imovel_codigo },
            { chave: "conc", titulo: "Concessionária", renderizar: (t) => t.concessionaria },
            { chave: "prot", titulo: "Protocolo", renderizar: (t) => t.protocolo ?? "-" },
            {
              chave: "st",
              titulo: "Estado",
              renderizar: (t) => (
                <SeloStatus
                  tom={
                    t.estado === "concluida" ? "ok" : t.estado === "indeferida" ? "erro" : "aviso"
                  }
                  texto={t.estado}
                />
              ),
            },
            {
              chave: "just",
              titulo: "Justificativa",
              renderizar: (t) => t.justificativa ?? "-",
            },
            {
              chave: "acoes",
              titulo: "Ações",
              renderizar: (t) =>
                podeEscrever && t.estado !== "concluida" ? (
                  <Botao
                    tamanho="sm"
                    variante="secundario"
                    onClick={() => {
                      setStatusAlvo(t);
                      setNovoEstado("concluida");
                      setJustificativa("");
                    }}
                  >
                    Atualizar estado
                  </Botao>
                ) : (
                  "-"
                ),
            },
          ]}
        />
      )}

      <Drawer
        aberto={drawerNova}
        titulo="Nova troca de titularidade"
        onFechar={() => setDrawerNova(false)}
      >
        <form onSubmit={(e) => void criarTroca(e)} style={{ display: "grid", gap: 12 }}>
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
            rotulo="Contrato ID"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="number"
                value={contratoId}
                onChange={(e) => setContratoId(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Concessionária"
            renderControle={({ id }) => (
              <select
                id={id}
                value={concessionaria}
                onChange={(e) => setConcessionaria(e.target.value as ConcessionariaTitularidade)}
              >
                {CONCESSIONARIAS_TITULARIDADE.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Protocolo"
            renderControle={({ id }) => (
              <input
                id={id}
                type="text"
                value={protocolo}
                onChange={(e) => setProtocolo(e.target.value)}
              />
            )}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setDrawerNova(false)}>
              Cancelar
            </Botao>
            <Botao type="submit">Criar troca</Botao>
          </div>
        </form>
      </Drawer>

      <Drawer
        aberto={statusAlvo !== null}
        titulo="Atualizar estado da troca"
        onFechar={() => setStatusAlvo(null)}
      >
        <form onSubmit={(e) => void salvarEstado(e)} style={{ display: "grid", gap: 12 }}>
          <CampoForm
            rotulo="Novo estado"
            renderControle={({ id }) => (
              <select
                id={id}
                value={novoEstado}
                onChange={(e) => setNovoEstado(e.target.value as EstadoTrocaTitularidade)}
              >
                {ESTADOS_TROCA_TITULARIDADE.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Justificativa"
            ajuda="Obrigatória ao indeferir (mínimo 3 caracteres)."
            renderControle={({ id, ariaDescribedBy }) => (
              <textarea
                id={id}
                aria-describedby={ariaDescribedBy}
                rows={3}
                value={justificativa}
                onChange={(e) => setJustificativa(e.target.value)}
              />
            )}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setStatusAlvo(null)}>
              Cancelar
            </Botao>
            <Botao type="submit">Salvar estado</Botao>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
