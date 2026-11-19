import { converterReaisParaCentavos, dataHojeSaoPaulo, formatarReais } from "@pinciara/shared";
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
  criarSeguroApi,
  listarSegurosApi,
  listarSegurosAVencerApi,
  registrarSinistroApi,
  type SeguroDto,
} from "../operacoesApi.js";

export function SegurosTab({ podeEscrever }: { podeEscrever: boolean }) {
  const { notificar } = useToast();
  const hoje = dataHojeSaoPaulo();
  const [lista, setLista] = useState<SeguroDto[]>([]);
  const [aVencer, setAVencer] = useState<SeguroDto[]>([]);
  const [imoveis, setImoveis] = useState<ImovelDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [drawerNovo, setDrawerNovo] = useState(false);
  const [imovelId, setImovelId] = useState("");
  const [seguradora, setSeguradora] = useState("");
  const [apolice, setApolice] = useState("");
  const [vigInicio, setVigInicio] = useState(hoje);
  const [vigFim, setVigFim] = useState(hoje);
  const [cobertura, setCobertura] = useState("300000,00");
  const [premio, setPremio] = useState("1200,00");

  const [sinistroAlvo, setSinistroAlvo] = useState<SeguroDto | null>(null);
  const [sinData, setSinData] = useState(hoje);
  const [sinDesc, setSinDesc] = useState("");
  const [sinValor, setSinValor] = useState("0,00");

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [sRes, avRes, imvRes] = await Promise.all([
        listarSegurosApi(),
        listarSegurosAVencerApi(30).catch(() => ({ dados: [] as SeguroDto[] })),
        listarImoveisApi({ limite: 100 }).catch(() => ({ dados: [] as ImovelDto[] })),
      ]);
      setLista(sRes.dados);
      setAVencer(avRes.dados);
      setImoveis(imvRes.dados);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar seguros.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function salvarSeguro(e: FormEvent) {
    e.preventDefault();
    if (!imovelId || !seguradora.trim() || !apolice.trim()) {
      return;
    }
    try {
      await criarSeguroApi({
        imovel_id: Number.parseInt(imovelId, 10),
        seguradora: seguradora.trim(),
        apolice: apolice.trim(),
        vigencia_inicio: vigInicio,
        vigencia_fim: vigFim,
        cobertura_centavos: converterReaisParaCentavos(cobertura).toString(),
        premio_centavos: converterReaisParaCentavos(premio).toString(),
      });
      notificar("sucesso", "Apólice registrada.");
      setDrawerNovo(false);
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao cadastrar apólice.",
      );
    }
  }

  async function enviarSinistro(e: FormEvent) {
    e.preventDefault();
    if (!sinistroAlvo || sinDesc.trim().length < 3) {
      return;
    }
    try {
      await registrarSinistroApi(sinistroAlvo.id, {
        data_ocorrencia: sinData,
        descricao: sinDesc.trim(),
        valor_reclamado_centavos: converterReaisParaCentavos(sinValor).toString(),
      });
      notificar("sucesso", "Sinistro registrado na apólice.");
      setSinistroAlvo(null);
      setSinDesc("");
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao registrar sinistro.",
      );
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {aVencer.length > 0 ? (
        <FaixaPendencia
          mensagem={`Apólices a vencer em 30 dias (${aVencer.length}): ${aVencer.map((s) => `${s.codigo} (${s.seguradora} - ${formatarDataPtBr(s.vigencia_fim)})`).join(", ")}`}
        />
      ) : null}

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        {podeEscrever ? <Botao onClick={() => setDrawerNovo(true)}>Nova apólice</Botao> : null}
      </div>

      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando seguros..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : lista.length === 0 ? (
        <EstadoTela
          estado="vazio"
          titulo="Nenhuma apólice cadastrada"
          descricao="Cadastre apólices de seguro vinculadas aos imóveis."
        />
      ) : (
        <TabelaDados
          legenda="Apólices de seguro"
          linhas={lista}
          obterId={(s) => s.id}
          colunas={[
            { chave: "cod", titulo: "Código", renderizar: (s) => s.codigo },
            { chave: "imv", titulo: "Imóvel", renderizar: (s) => s.imovel_codigo },
            { chave: "seg", titulo: "Seguradora", renderizar: (s) => s.seguradora },
            { chave: "apo", titulo: "Apólice", renderizar: (s) => s.apolice },
            {
              chave: "fim",
              titulo: "Vigência até",
              renderizar: (s) => formatarDataPtBr(s.vigencia_fim),
            },
            {
              chave: "cob",
              titulo: "Cobertura",
              numerica: true,
              renderizar: (s) => formatarReais(BigInt(s.cobertura_centavos)),
            },
            {
              chave: "st",
              titulo: "Estado",
              renderizar: (s) => (
                <SeloStatus
                  tom={s.estado === "ativo" ? "ok" : s.estado === "a_vencer" ? "aviso" : "erro"}
                  texto={s.estado}
                />
              ),
            },
            {
              chave: "acoes",
              titulo: "Ações",
              renderizar: (s) =>
                podeEscrever && (s.estado === "ativo" || s.estado === "a_vencer") ? (
                  <Botao tamanho="sm" variante="secundario" onClick={() => setSinistroAlvo(s)}>
                    Registrar sinistro
                  </Botao>
                ) : (
                  "-"
                ),
            },
          ]}
        />
      )}

      <Drawer
        aberto={drawerNovo}
        titulo="Nova apólice de seguro"
        onFechar={() => setDrawerNovo(false)}
      >
        <form onSubmit={(e) => void salvarSeguro(e)} style={{ display: "grid", gap: 12 }}>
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
                    {i.codigo} — {i.logradouro}, {i.numero}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Seguradora"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={seguradora}
                onChange={(e) => setSeguradora(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Número da apólice"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={apolice}
                onChange={(e) => setApolice(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Vigência início"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="date"
                value={vigInicio}
                onChange={(e) => setVigInicio(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Vigência fim"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="date"
                value={vigFim}
                onChange={(e) => setVigFim(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Cobertura (R$)"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={cobertura}
                onChange={(e) => setCobertura(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Prêmio (R$)"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={premio}
                onChange={(e) => setPremio(e.target.value)}
                required={required}
              />
            )}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setDrawerNovo(false)}>
              Cancelar
            </Botao>
            <Botao type="submit">Salvar apólice</Botao>
          </div>
        </form>
      </Drawer>

      <Drawer
        aberto={sinistroAlvo !== null}
        titulo={sinistroAlvo ? `Sinistro — ${sinistroAlvo.codigo}` : "Sinistro"}
        onFechar={() => setSinistroAlvo(null)}
      >
        <form onSubmit={(e) => void enviarSinistro(e)} style={{ display: "grid", gap: 12 }}>
          <CampoForm
            rotulo="Data da ocorrência"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="date"
                value={sinData}
                onChange={(e) => setSinData(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Descrição"
            obrigatorio
            renderControle={({ id, required }) => (
              <textarea
                id={id}
                rows={3}
                value={sinDesc}
                onChange={(e) => setSinDesc(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Valor reclamado (R$)"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={sinValor}
                onChange={(e) => setSinValor(e.target.value)}
                required={required}
              />
            )}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setSinistroAlvo(null)}>
              Cancelar
            </Botao>
            <Botao type="submit">Registrar sinistro</Botao>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
