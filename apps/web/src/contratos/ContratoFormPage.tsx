import {
  CriarContratoSchema,
  converterReaisParaCentavos,
  INDICES_REAJUSTE,
  type IndiceReajuste,
  TIPOS_LOCACAO,
  type TipoLocacao,
} from "@pinciara/shared";
import { Plus, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { ErroApiCliente } from "../api/cliente.js";
import {
  type ImovelDto,
  listarImoveisApi,
  listarPessoasApi,
  type PessoaDto,
  pbParaTextoPercentual,
  textoPercentualParaPb,
} from "../cadastros/cadastrosApi.js";
import { Botao, CampoForm, FormGrade, FormSecao, useToast } from "../design/index.js";
import { criarContratoApi } from "./contratosApi.js";

interface LinhaInquilinoForm {
  key: string;
  pessoaId: string;
  cotaTexto: string;
}

export function ContratoFormPage() {
  const navigate = useNavigate();
  const { notificar } = useToast();

  const [imoveis, setImoveis] = useState<ImovelDto[]>([]);
  const [pessoas, setPessoas] = useState<PessoaDto[]>([]);

  const [imovelId, setImovelId] = useState("");
  const [tipoLocacao, setTipoLocacao] = useState<TipoLocacao>("residencial");
  const [inicio, setInicio] = useState("2026-12-01");
  const [fim, setFim] = useState("2029-11-30");
  const [dataBase, setDataBase] = useState("2026-12-01");
  const [diaVencimento, setDiaVencimento] = useState("5");
  const [aluguelTexto, setAluguelTexto] = useState("");
  const [taxaAdmTexto, setTaxaAdmTexto] = useState("10");
  const [indiceReajuste, setIndiceReajuste] = useState<IndiceReajuste>("IGP-M");
  const [multaMeses, setMultaMeses] = useState("3");
  const [observacoes, setObservacoes] = useState("");

  const [inquilinos, setInquilinos] = useState<LinhaInquilinoForm[]>([
    { key: "inq-1", pessoaId: "", cotaTexto: "100" },
  ]);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    Promise.all([listarImoveisApi({ limite: 100 }), listarPessoasApi({ limite: 100 })])
      .then(([ims, pes]) => {
        setImoveis(ims.dados ?? []);
        setPessoas(pes.dados ?? []);
      })
      .catch(() => {
        // Segue renderizado mesmo sem listas previas.
      });
  }, []);

  async function aoSubmeter(evento: FormEvent): Promise<void> {
    evento.preventDefault();
    setErroGeral(null);

    let aluguelCentavos: string;
    try {
      aluguelCentavos = converterReaisParaCentavos(aluguelTexto).toString();
    } catch {
      setErroGeral("Informe o valor do aluguel mensal em reais (ex.: 2.500,00).");
      return;
    }

    const taxaPb = textoPercentualParaPb(taxaAdmTexto);
    if (taxaPb === null) {
      setErroGeral("Taxa de administração inválida.");
      return;
    }

    let somaPb = 0;
    const cotasPayload: Array<{ pessoa_id: number; cota_pb: number }> = [];
    for (const item of inquilinos) {
      const pb = textoPercentualParaPb(item.cotaTexto);
      if (!pb || pb <= 0) {
        setErroGeral("Cotas dos inquilinos devem ser positivas.");
        return;
      }
      somaPb += pb;
      const pid = Number.parseInt(item.pessoaId, 10);
      if (!Number.isInteger(pid) || pid <= 0) {
        setErroGeral("Selecione todos os inquilinos do contrato.");
        return;
      }
      cotasPayload.push({ pessoa_id: pid, cota_pb: pb });
    }

    if (somaPb !== 10000) {
      setErroGeral(
        `As cotas dos inquilinos devem somar exatamente 100% (atualmente ${pbParaTextoPercentual(somaPb)}%).`,
      );
      return;
    }

    const parsed = CriarContratoSchema.safeParse({
      imovel_id: Number.parseInt(imovelId, 10),
      tipo_locacao: tipoLocacao,
      inicio,
      fim,
      data_base: dataBase,
      dia_vencimento: Number.parseInt(diaVencimento, 10),
      aluguel_centavos: aluguelCentavos,
      taxa_adm_pb: taxaPb,
      indice_reajuste: indiceReajuste,
      multa_rescisao_meses: Number.parseInt(multaMeses, 10),
      observacoes: observacoes.trim() || null,
      inquilinos: cotasPayload,
    });

    if (!parsed.success) {
      setErroGeral(parsed.error.issues[0]?.message ?? "Revise os campos do contrato.");
      return;
    }

    setSalvando(true);
    try {
      const criado = await criarContratoApi(parsed.data);
      notificar("sucesso", `Contrato ${criado.codigo} cadastrado.`);
      navigate(`/contratos/${criado.id}`);
    } catch (causa) {
      setErroGeral(causa instanceof ErroApiCliente ? causa.message : "Falha ao salvar contrato.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section aria-labelledby="titulo-novo-contrato">
      <h1 id="titulo-novo-contrato" className="titulo-pagina" style={{ marginBottom: 16 }}>
        Novo contrato de locação
      </h1>

      {erroGeral ? (
        <div className="faixa faixa-erro" role="alert" style={{ marginBottom: 14 }}>
          {erroGeral}
        </div>
      ) : null}

      <FormGrade
        ariaLabel="Formulário de novo contrato"
        textoSalvar="Salvar contrato"
        salvando={salvando}
        onCancelar={() => navigate("/contratos")}
        onSubmit={(e) => void aoSubmeter(e)}
      >
        <FormSecao titulo="Objeto e prazos" colunas={2}>
          <CampoForm
            rotulo="Imóvel"
            obrigatorio
            renderControle={({ id }) => (
              <select
                id={id}
                className="campo-input"
                value={imovelId}
                onChange={(e) => setImovelId(e.target.value)}
              >
                <option value="">Selecione um imóvel...</option>
                {imoveis.map((im) => (
                  <option key={im.id} value={String(im.id)}>
                    {im.codigo} - {im.logradouro}, {im.numero}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Tipo de locação"
            renderControle={({ id }) => (
              <select
                id={id}
                className="campo-input"
                value={tipoLocacao}
                onChange={(e) => setTipoLocacao(e.target.value as TipoLocacao)}
              >
                {TIPOS_LOCACAO.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Início"
            obrigatorio
            renderControle={({ id }) => (
              <input
                id={id}
                type="date"
                className="campo-input"
                value={inicio}
                onChange={(e) => setInicio(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="Término"
            obrigatorio
            renderControle={({ id }) => (
              <input
                id={id}
                type="date"
                className="campo-input"
                value={fim}
                onChange={(e) => setFim(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="Data-base de reajuste"
            obrigatorio
            renderControle={({ id }) => (
              <input
                id={id}
                type="date"
                className="campo-input"
                value={dataBase}
                onChange={(e) => setDataBase(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="Dia de vencimento"
            obrigatorio
            renderControle={({ id }) => (
              <input
                id={id}
                type="number"
                className="campo-input"
                value={diaVencimento}
                onChange={(e) => setDiaVencimento(e.target.value)}
              />
            )}
          />
        </FormSecao>

        <FormSecao titulo="Valores e índice" colunas={2}>
          <CampoForm
            rotulo="Aluguel mensal (R$)"
            obrigatorio
            renderControle={({ id }) => (
              <input
                id={id}
                type="text"
                className="campo-input"
                placeholder="2.500,00"
                value={aluguelTexto}
                onChange={(e) => setAluguelTexto(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="Taxa de administração (%)"
            obrigatorio
            renderControle={({ id }) => (
              <input
                id={id}
                type="text"
                className="campo-input"
                value={taxaAdmTexto}
                onChange={(e) => setTaxaAdmTexto(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="Índice de reajuste"
            renderControle={({ id }) => (
              <select
                id={id}
                className="campo-input"
                value={indiceReajuste}
                onChange={(e) => setIndiceReajuste(e.target.value as IndiceReajuste)}
              >
                {INDICES_REAJUSTE.map((ind) => (
                  <option key={ind} value={ind}>
                    {ind}
                  </option>
                ))}
              </select>
            )}
          />
          <CampoForm
            rotulo="Multa rescisão (meses)"
            renderControle={({ id }) => (
              <input
                id={id}
                type="number"
                className="campo-input"
                value={multaMeses}
                onChange={(e) => setMultaMeses(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="Observações"
            linhaCheia
            renderControle={({ id }) => (
              <textarea
                id={id}
                rows={3}
                className="campo-input"
                style={{ height: "auto", padding: "8px 10px" }}
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
              />
            )}
          />
        </FormSecao>

        <FormSecao titulo="Inquilinos e cotas (100%)" colunas={1}>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Botao
              tamanho="sm"
              icone={<Plus size={14} aria-hidden="true" />}
              onClick={() =>
                setInquilinos((prev) => [
                  ...prev,
                  { key: `inq-${Date.now()}`, pessoaId: "", cotaTexto: "0" },
                ])
              }
            >
              Adicionar inquilino
            </Botao>
          </div>
          {inquilinos.map((linha) => (
            <div key={linha.key} className="form-grade form-grade-2" style={{ alignItems: "end" }}>
              <CampoForm
                rotulo="Inquilino"
                obrigatorio
                renderControle={({ id }) => (
                  <select
                    id={id}
                    className="campo-input"
                    value={linha.pessoaId}
                    onChange={(e) =>
                      setInquilinos((prev) =>
                        prev.map((x) =>
                          x.key === linha.key ? { ...x, pessoaId: e.target.value } : x,
                        ),
                      )
                    }
                  >
                    <option value="">Selecione...</option>
                    {pessoas.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.codigo} - {p.nome}
                      </option>
                    ))}
                  </select>
                )}
              />
              <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                <CampoForm
                  rotulo="Cota do inquilino (%)"
                  obrigatorio
                  renderControle={({ id }) => (
                    <input
                      id={id}
                      type="text"
                      className="campo-input"
                      value={linha.cotaTexto}
                      onChange={(e) =>
                        setInquilinos((prev) =>
                          prev.map((x) =>
                            x.key === linha.key ? { ...x, cotaTexto: e.target.value } : x,
                          ),
                        )
                      }
                    />
                  )}
                />
                {inquilinos.length > 1 ? (
                  <Botao
                    tamanho="sm"
                    variante="fantasma"
                    aria-label="Remover inquilino"
                    onClick={() => setInquilinos((prev) => prev.filter((x) => x.key !== linha.key))}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </Botao>
                ) : null}
              </div>
            </div>
          ))}
        </FormSecao>
      </FormGrade>
    </section>
  );
}
