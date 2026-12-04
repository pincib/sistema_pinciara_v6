import {
  type CampoCaracteristica,
  type ColunaComodidade,
  CriarImovelSchema,
  caracteristicasPara,
  comodidadesPara,
  FINALIDADES_IMOVEL,
  type FinalidadeImovel,
  PRETENSOES_IMOVEL,
  type PretensaoImovel,
  TIPOS_IMOVEL,
  type TipoImovel,
  type TipoPessoa,
} from "@pinciara/shared";
import { Plus, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { ErroApiCliente } from "../api/cliente.js";
import { Botao, CampoForm, EstadoTela, FormGrade, FormSecao, useToast } from "../design/index.js";
import {
  atualizarImovelApi,
  buscarImovelApi,
  criarImovelApi,
  type EdificioDto,
  type ImovelDetalhesDto,
  listarEdificiosApi,
  listarPessoasApi,
  type PessoaDto,
  pbParaTextoPercentual,
  textoPercentualParaPb,
} from "./cadastrosApi.js";

function parsearMetragemM2(texto: string): number | null | undefined {
  const limpo = texto.trim().replace(/\s+/g, "");
  if (!limpo) {
    return null;
  }
  const normalizado = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  const match = /^(\d+)(?:\.(\d+))?$/.exec(normalizado);
  if (!match) {
    return undefined;
  }
  const parteInteira = Number.parseInt(match[1] ?? "0", 10);
  const parteDecimal = match[2];
  if (!parteDecimal) {
    return parteInteira;
  }
  const casas = Math.min(parteDecimal.length, 4);
  const escala = 10 ** casas;
  const fracao = Number.parseInt(parteDecimal.slice(0, casas), 10);
  return (parteInteira * escala + fracao) / escala;
}

interface LinhaProprietarioForm {
  key: string;
  modo: "existente" | "inline";
  pessoaId: string;
  cotaTexto: string;
  inlineTipo: TipoPessoa;
  inlineNome: string;
  inlineDocumento: string;
  inlineContato: string;
}

export function ImovelFormPage() {
  const { id } = useParams<{ id?: string }>();
  const ehEdicao = Boolean(id);
  const navigate = useNavigate();
  const { notificar } = useToast();

  const [carregando, setCarregando] = useState(ehEdicao);
  const [versao, setVersao] = useState(1);
  const [edificios, setEdificios] = useState<EdificioDto[]>([]);
  const [pessoas, setPessoas] = useState<PessoaDto[]>([]);

  const [tipoImovel, setTipoImovel] = useState<TipoImovel>("apartamento");
  const [edificioId, setEdificioId] = useState("");
  const [pretensao, setPretensao] = useState<PretensaoImovel>("locacao");
  const [finalidade, setFinalidade] = useState<FinalidadeImovel>("residencial");
  const [locado, setLocado] = useState(false);
  const [localChaves, setLocalChaves] = useState("");
  const [pendente, setPendente] = useState(false);

  const [cep, setCep] = useState("");
  const [logradouro, setLogradouro] = useState("");
  const [numero, setNumero] = useState("");
  const [complemento, setComplemento] = useState("");
  const [bairro, setBairro] = useState("");
  const [cidade, setCidade] = useState("Niterói");
  const [estado, setEstado] = useState("RJ");

  const [metragem, setMetragem] = useState("");
  const [quartos, setQuartos] = useState("");
  const [banheiros, setBanheiros] = useState("");
  const [vagasCobertas, setVagasCobertas] = useState("0");
  const [vagasDescobertas, setVagasDescobertas] = useState("0");
  const [salas, setSalas] = useState("");
  const [lavabos, setLavabos] = useState("");
  const [caracteristicas, setCaracteristicas] = useState<Record<string, string>>({});
  const camposCaracteristicas = caracteristicasPara(finalidade, tipoImovel);
  const caracteristicasPreenchidas: Record<string, string> = Object.fromEntries(
    camposCaracteristicas
      .map((campo) => [campo.chave, (caracteristicas[campo.chave] ?? "").trim()] as const)
      .filter(([, v]) => v !== ""),
  );
  const [detalhesOriginais, setDetalhesOriginais] = useState<ImovelDetalhesDto | null>(null);
  const [comodidades, setComodidades] = useState<Record<ColunaComodidade, Record<string, boolean>>>(
    {
      infraestrutura: {},
      servicos: {},
      lazer: {},
      social: {},
      intima: {},
    },
  );
  const [iptu, setIptu] = useState("");
  const [funesbom, setFunesbom] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [descricao, setDescricao] = useState("");

  const [linhasProp, setLinhasProp] = useState<LinhaProprietarioForm[]>([
    {
      key: "p-1",
      modo: "existente",
      pessoaId: "",
      cotaTexto: "100",
      inlineTipo: "PF",
      inlineNome: "",
      inlineDocumento: "",
      inlineContato: "",
    },
  ]);

  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    Promise.all([listarEdificiosApi(), listarPessoasApi({ papel: "proprietario", limite: 100 })])
      .then(([eds, pes]) => {
        setEdificios(eds);
        setPessoas(pes.dados ?? []);
      })
      .catch(() => {
        // Listas auxiliares falharam; formulario segue preenchivel.
      });

    if (!ehEdicao || !id) {
      return;
    }
    buscarImovelApi(Number.parseInt(id, 10), true)
      .then((im) => {
        setVersao(im.versao);
        setTipoImovel(im.tipo_imovel);
        setEdificioId(im.edificio_id ? String(im.edificio_id) : "");
        setPretensao(im.pretensao);
        setFinalidade(im.finalidade);
        setLocado(im.locado);
        setLocalChaves(im.local_chaves);
        setPendente(im.pendente);
        setCep(im.cep);
        setLogradouro(im.logradouro);
        setNumero(im.numero);
        setComplemento(im.complemento ?? "");
        setBairro(im.bairro ?? "");
        setCidade(im.cidade);
        setEstado(im.estado);
        setMetragem(im.detalhes.metragem_m2 ?? "");
        setQuartos(im.detalhes.quartos !== null ? String(im.detalhes.quartos) : "");
        setBanheiros(im.detalhes.banheiros !== null ? String(im.detalhes.banheiros) : "");
        setVagasCobertas(String(im.detalhes.vagas_cobertas ?? 0));
        setVagasDescobertas(String(im.detalhes.vagas_descobertas ?? 0));
        setSalas(im.detalhes.salas !== null ? String(im.detalhes.salas) : "");
        setLavabos(im.detalhes.lavabos !== null ? String(im.detalhes.lavabos) : "");
        setCaracteristicas(im.detalhes.caracteristicas ?? {});
        setDetalhesOriginais(im.detalhes);
        setComodidades({
          infraestrutura: im.detalhes.infraestrutura,
          servicos: im.detalhes.servicos,
          lazer: im.detalhes.lazer,
          social: im.detalhes.social,
          intima: im.detalhes.intima,
        });
        setIptu(im.iptu_inscricao ?? "");
        setFunesbom(im.funesbom_inscricao ?? "");
        setObservacoes(im.observacoes ?? "");
        setDescricao(im.descricao ?? "");
        if (im.proprietarios.length > 0) {
          setLinhasProp(
            im.proprietarios.map((p, idx) => ({
              key: `p-${idx}-${p.pessoa_id}`,
              modo: "existente",
              pessoaId: String(p.pessoa_id),
              cotaTexto: pbParaTextoPercentual(p.cota_pb),
              inlineTipo: "PF",
              inlineNome: "",
              inlineDocumento: "",
              inlineContato: "",
            })),
          );
        }
      })
      .catch((causa) => {
        setErroGeral(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar imóvel.");
      })
      .finally(() => setCarregando(false));
  }, [ehEdicao, id]);

  function atualizarLinha(key: string, patch: Partial<LinhaProprietarioForm>): void {
    setLinhasProp((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function ativarInlinePrincipal(): void {
    setLinhasProp((prev) => {
      const primeira = prev[0];
      if (!primeira) {
        return prev;
      }
      return [{ ...primeira, modo: "inline" }, ...prev.slice(1)];
    });
  }

  async function aoSubmeter(evento: FormEvent): Promise<void> {
    evento.preventDefault();
    setErroGeral(null);

    const metragemM2 = parsearMetragemM2(metragem);
    if (metragemM2 === undefined) {
      setErroGeral("Informe uma metragem válida (ex.: 85,5).");
      return;
    }

    if (!ehEdicao) {
      let somaPb = 0;
      const proprietariosPayload: CriarImovelInputPayload[] = [];
      for (const l of linhasProp) {
        const pb = textoPercentualParaPb(l.cotaTexto);
        if (!pb || pb <= 0) {
          setErroGeral("Informe cotas válidas maiores que 0% (ex.: 50 ou 100).");
          return;
        }
        somaPb += pb;
        if (l.modo === "inline") {
          proprietariosPayload.push({
            cota_pb: pb,
            nova_pessoa: {
              tipo_pessoa: l.inlineTipo,
              nome: l.inlineNome,
              cpf_cnpj: l.inlineDocumento.trim() || null,
              telefone: l.inlineContato.trim() || null,
              papel_principal: "proprietario",
              pendente: pendente || !l.inlineDocumento.trim() || !l.inlineContato.trim(),
              emails_extras: [],
              campos: {},
            },
          });
        } else {
          const pid = Number.parseInt(l.pessoaId, 10);
          if (!Number.isInteger(pid) || pid <= 0) {
            setErroGeral("Selecione os proprietários existentes ou cadastre um novo proprietário.");
            return;
          }
          proprietariosPayload.push({ pessoa_id: pid, cota_pb: pb });
        }
      }

      if (somaPb !== 10000) {
        setErroGeral(
          `As cotas dos proprietários devem somar exatamente 100% (atualmente ${pbParaTextoPercentual(somaPb)}%).`,
        );
        return;
      }

      const dadosImovel = {
        tipo_imovel: tipoImovel,
        edificio_id: edificioId ? Number.parseInt(edificioId, 10) : null,
        logradouro,
        numero,
        complemento: complemento.trim() || null,
        bairro: bairro.trim() || null,
        cidade,
        estado,
        cep,
        pretensao,
        finalidade,
        locado,
        local_chaves: localChaves,
        iptu_inscricao: iptu.trim() || null,
        funesbom_inscricao: funesbom.trim() || null,
        observacoes: observacoes.trim() || null,
        descricao: descricao.trim() || null,
        pendente,
        detalhes: {
          metragem_m2: metragemM2,
          quartos: quartos ? Number.parseInt(quartos, 10) : null,
          banheiros: banheiros ? Number.parseInt(banheiros, 10) : null,
          vagas_cobertas: Number.parseInt(vagasCobertas || "0", 10) || 0,
          vagas_descobertas: Number.parseInt(vagasDescobertas || "0", 10) || 0,
          salas: salas ? Number.parseInt(salas, 10) : null,
          lavabos: lavabos ? Number.parseInt(lavabos, 10) : null,
          ...comodidades,
          caracteristicas: caracteristicasPreenchidas,
        },
        proprietarios: proprietariosPayload,
      };

      const parsed = CriarImovelSchema.safeParse(dadosImovel);
      if (!parsed.success) {
        setErroGeral(parsed.error.issues[0]?.message ?? "Revise os campos obrigatórios.");
        return;
      }

      setSalvando(true);
      try {
        const criado = await criarImovelApi(parsed.data);
        notificar("sucesso", `Imóvel ${criado.codigo} cadastrado.`);
        navigate(`/cadastros/imoveis/${criado.id}`);
      } catch (causa) {
        setErroGeral(causa instanceof ErroApiCliente ? causa.message : "Erro ao salvar imóvel.");
      } finally {
        setSalvando(false);
      }
      return;
    }

    if (!id) {
      return;
    }
    setSalvando(true);
    try {
      await atualizarImovelApi(Number.parseInt(id, 10), {
        versao,
        tipo_imovel: tipoImovel,
        edificio_id: edificioId ? Number.parseInt(edificioId, 10) : null,
        logradouro,
        numero,
        complemento: complemento.trim() || null,
        bairro: bairro.trim() || null,
        cidade,
        estado,
        cep,
        pretensao,
        finalidade,
        locado,
        local_chaves: localChaves,
        iptu_inscricao: iptu.trim() || null,
        funesbom_inscricao: funesbom.trim() || null,
        observacoes: observacoes.trim() || null,
        descricao: descricao.trim() || null,
        detalhes: {
          salas: salas ? Number.parseInt(salas, 10) : null,
          lavabos: lavabos ? Number.parseInt(lavabos, 10) : null,
          vagas_descobertas: Number.parseInt(vagasDescobertas || "0", 10) || 0,
          ...comodidades,
          // mantém valores de campos que não aparecem para a finalidade atual
          caracteristicas: {
            ...(detalhesOriginais?.caracteristicas ?? {}),
            ...caracteristicasPreenchidas,
          },
          metragem_m2: metragemM2,
          quartos: quartos ? Number.parseInt(quartos, 10) : null,
          banheiros: banheiros ? Number.parseInt(banheiros, 10) : null,
          vagas_cobertas: Number.parseInt(vagasCobertas || "0", 10) || 0,
        },
      });
      notificar("sucesso", "Imóvel atualizado.");
      navigate(`/cadastros/imoveis/${id}`);
    } catch (causa) {
      setErroGeral(
        causa instanceof ErroApiCliente
          ? causa.message
          : "Não foi possível atualizar o imóvel. Recarregue a página e tente novamente.",
      );
    } finally {
      setSalvando(false);
    }
  }

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Carregando formulário de imóvel..." />;
  }

  const somaAtualPb = linhasProp.reduce(
    (acc, l) => acc + (textoPercentualParaPb(l.cotaTexto) ?? 0),
    0,
  );

  return (
    <section aria-labelledby="titulo-form-imovel">
      <h1 id="titulo-form-imovel" className="titulo-pagina" style={{ marginBottom: 16 }}>
        {ehEdicao ? "Editar imóvel" : "Novo imóvel"}
      </h1>

      {erroGeral ? (
        <div className="faixa faixa-erro" role="alert" style={{ marginBottom: 14 }}>
          {erroGeral}
        </div>
      ) : null}

      <FormGrade
        ariaLabel="Formulário de imóvel"
        secoesIndice={[
          { id: "secao-identificacao", titulo: "Identificação" },
          { id: "secao-endereco", titulo: "Endereço" },
          { id: "secao-detalhes", titulo: "Detalhes e inscrições" },
          { id: "secao-car-caracteristicas", titulo: "Características" },
          { id: "secao-car-metragem", titulo: "Metragem" },
          { id: "secao-car-estrutura", titulo: "Estrutura" },
          { id: "secao-comodidades", titulo: "Comodidades" },
          { id: "secao-car-confidencial", titulo: "Confidencial" },
          ...(ehEdicao ? [] : [{ id: "secao-proprietarios", titulo: "Proprietários (100%)" }]),
        ]}
        textoSalvar="Salvar imóvel"
        salvando={salvando}
        onCancelar={() => navigate("/cadastros/imoveis")}
        onSubmit={(e) => void aoSubmeter(e)}
      >
        <FormSecao id="secao-identificacao" titulo="Identificação" colunas={2}>
          <CampoForm
            rotulo="Tipo de imóvel"
            obrigatorio
            renderControle={({ id: cid }) => (
              <select
                id={cid}
                className="campo-input"
                value={tipoImovel}
                onChange={(e) => setTipoImovel(e.target.value as TipoImovel)}
              >
                {TIPOS_IMOVEL.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}
          />

          <CampoForm
            rotulo="Edifício / Condomínio"
            renderControle={({ id: cid }) => (
              <select
                id={cid}
                className="campo-input"
                value={edificioId}
                onChange={(e) => setEdificioId(e.target.value)}
              >
                <option value="">Sem edifício vinculado</option>
                {edificios.map((ed) => (
                  <option key={ed.id} value={String(ed.id)}>
                    {ed.codigo} - {ed.nome}
                  </option>
                ))}
              </select>
            )}
          />

          <CampoForm
            rotulo="Pretensão"
            obrigatorio
            renderControle={({ id: cid }) => (
              <select
                id={cid}
                className="campo-input"
                value={pretensao}
                onChange={(e) => setPretensao(e.target.value as PretensaoImovel)}
              >
                {PRETENSOES_IMOVEL.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            )}
          />

          <CampoForm
            rotulo="Finalidade"
            obrigatorio
            renderControle={({ id: cid }) => (
              <select
                id={cid}
                className="campo-input"
                value={finalidade}
                onChange={(e) => setFinalidade(e.target.value as FinalidadeImovel)}
              >
                {FINALIDADES_IMOVEL.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            )}
          />

          <CampoForm
            rotulo="Local das chaves"
            obrigatorio
            renderControle={({ id: cid, required }) => (
              <input
                id={cid}
                type="text"
                className="campo-input"
                value={localChaves}
                onChange={(e) => setLocalChaves(e.target.value)}
                required={required}
              />
            )}
          />

          <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 22 }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={locado}
                onChange={(e) => setLocado(e.target.checked)}
              />
              <span>Imóvel locado</span>
            </label>
            {!ehEdicao ? (
              <label style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <input
                  type="checkbox"
                  checked={pendente}
                  onChange={(e) => setPendente(e.target.checked)}
                />
                <span>Salvar como pendente (concluir depois)</span>
              </label>
            ) : null}
          </div>
        </FormSecao>

        <FormSecao id="secao-endereco" titulo="Endereço" colunas={2}>
          <CampoForm
            rotulo="CEP"
            obrigatorio
            renderControle={({ id: cid, required }) => (
              <input
                id={cid}
                type="text"
                className="campo-input"
                value={cep}
                onChange={(e) => setCep(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Logradouro"
            obrigatorio
            renderControle={({ id: cid, required }) => (
              <input
                id={cid}
                type="text"
                className="campo-input"
                value={logradouro}
                onChange={(e) => setLogradouro(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Número"
            obrigatorio
            renderControle={({ id: cid, required }) => (
              <input
                id={cid}
                type="text"
                className="campo-input"
                value={numero}
                onChange={(e) => setNumero(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Complemento"
            renderControle={({ id: cid }) => (
              <input
                id={cid}
                type="text"
                className="campo-input"
                value={complemento}
                onChange={(e) => setComplemento(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="Bairro"
            renderControle={({ id: cid }) => (
              <input
                id={cid}
                type="text"
                className="campo-input"
                value={bairro}
                onChange={(e) => setBairro(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="Cidade"
            obrigatorio
            renderControle={({ id: cid, required }) => (
              <input
                id={cid}
                type="text"
                className="campo-input"
                value={cidade}
                onChange={(e) => setCidade(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Estado"
            obrigatorio
            renderControle={({ id: cid, required }) => (
              <input
                id={cid}
                type="text"
                maxLength={2}
                className="campo-input"
                value={estado}
                onChange={(e) => setEstado(e.target.value)}
                required={required}
              />
            )}
          />
        </FormSecao>

        <FormSecao id="secao-detalhes" titulo="Detalhes e inscrições" colunas={2}>
          <CampoForm
            rotulo="Metragem (m²)"
            renderControle={({ id: cid }) => (
              <input
                id={cid}
                type="text"
                className="campo-input"
                value={metragem}
                onChange={(e) => setMetragem(e.target.value)}
              />
            )}
          />
          {finalidade !== "comercial" ? (
            <CampoForm
              rotulo="Quartos"
              renderControle={({ id: cid }) => (
                <input
                  id={cid}
                  type="number"
                  className="campo-input"
                  value={quartos}
                  onChange={(e) => setQuartos(e.target.value)}
                />
              )}
            />
          ) : null}
          {(
            [
              ["Nº de salas", salas, setSalas],
              ["Lavabos", lavabos, setLavabos],
              ["Vagas descobertas", vagasDescobertas, setVagasDescobertas],
            ] as const
          ).map(([rotulo, valor, definir]) => (
            <CampoForm
              key={rotulo}
              rotulo={rotulo}
              renderControle={({ id: cid }) => (
                <input
                  id={cid}
                  type="number"
                  min={0}
                  className="campo-input"
                  value={valor}
                  onChange={(e) => definir(e.target.value)}
                />
              )}
            />
          ))}
          <CampoForm
            rotulo="Banheiros"
            renderControle={({ id: cid }) => (
              <input
                id={cid}
                type="number"
                className="campo-input"
                value={banheiros}
                onChange={(e) => setBanheiros(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="Vagas cobertas"
            renderControle={({ id: cid }) => (
              <input
                id={cid}
                type="number"
                className="campo-input"
                value={vagasCobertas}
                onChange={(e) => setVagasCobertas(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="Inscrição IPTU"
            renderControle={({ id: cid }) => (
              <input
                id={cid}
                type="text"
                className="campo-input"
                value={iptu}
                onChange={(e) => setIptu(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="Inscrição Funesbom"
            renderControle={({ id: cid }) => (
              <input
                id={cid}
                type="text"
                className="campo-input"
                value={funesbom}
                onChange={(e) => setFunesbom(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="Observações"
            linhaCheia
            renderControle={({ id: cid }) => (
              <textarea
                id={cid}
                rows={3}
                className="campo-input"
                style={{ height: "auto", padding: "8px 10px" }}
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="Descrição do imóvel"
            linhaCheia
            ajuda={`Aparece na aba Descrição da ficha. Descreva como o imóvel é, sem dados confidenciais. ${descricao.length}/5000 caracteres.`}
            renderControle={({ id: cid, ariaDescribedBy }) => (
              <textarea
                id={cid}
                aria-describedby={ariaDescribedBy}
                rows={6}
                maxLength={5000}
                className="campo-input"
                style={{ height: "auto", padding: "8px 10px" }}
                placeholder="Ex.: Apartamento de 3 quartos (1 suíte), sala ampla com varanda gourmet, cozinha planejada, andar alto, sol da manhã, prédio com piscina e academia..."
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
              />
            )}
          />
        </FormSecao>

        {(
          [
            ["caracteristicas", "Características"],
            ["metragem", "Metragem"],
            ["estrutura", "Estrutura"],
            ["confidencial", "Confidencial"],
          ] as const
        ).map(([secao, titulo]) => (
          <FormSecao key={secao} id={`secao-car-${secao}`} titulo={titulo} colunas={2}>
            {camposCaracteristicas
              .filter((campo) => campo.secao === secao)
              .map((campo) => (
                <CampoCaracteristicaForm
                  key={campo.chave}
                  campo={campo}
                  valor={caracteristicas[campo.chave] ?? ""}
                  onMudar={(v) => setCaracteristicas((atual) => ({ ...atual, [campo.chave]: v }))}
                />
              ))}
          </FormSecao>
        ))}

        <FormSecao
          id="secao-comodidades"
          titulo={`Comodidades (${finalidade === "comercial" ? "comercial" : "residencial"})`}
          colunas={1}
        >
          {comodidadesPara(finalidade, tipoImovel).map((grupo) => (
            <fieldset key={grupo.titulo} style={{ border: 0, padding: 0, margin: "0 0 20px" }}>
              <legend className="texto-apoio" style={{ fontWeight: 600, marginBottom: 10 }}>
                {grupo.titulo}
              </legend>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                  gap: "12px 24px",
                }}
              >
                {grupo.itens.map((item) => (
                  <label
                    key={item.chave}
                    style={{ display: "inline-flex", gap: 8, alignItems: "center" }}
                  >
                    <input
                      type="checkbox"
                      checked={comodidades[grupo.coluna][item.chave] === true}
                      onChange={(e) =>
                        setComodidades((atual) => ({
                          ...atual,
                          [grupo.coluna]: {
                            ...atual[grupo.coluna],
                            [item.chave]: e.target.checked,
                          },
                        }))
                      }
                    />
                    {item.rotulo}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </FormSecao>

        {!ehEdicao ? (
          <FormSecao id="secao-proprietarios" titulo="Proprietários (100%)" colunas={1}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="texto-apoio">
                Soma atual: <strong>{pbParaTextoPercentual(somaAtualPb)}%</strong> (exigido 100%)
              </span>
              <div className="lista-acoes">
                <Botao tamanho="sm" onClick={ativarInlinePrincipal}>
                  Novo proprietário
                </Botao>
                <Botao
                  tamanho="sm"
                  icone={<Plus size={14} aria-hidden="true" />}
                  onClick={() =>
                    setLinhasProp((prev) => [
                      ...prev,
                      {
                        key: `p-${Date.now()}`,
                        modo: "existente",
                        pessoaId: "",
                        cotaTexto: "0",
                        inlineTipo: "PF",
                        inlineNome: "",
                        inlineDocumento: "",
                        inlineContato: "",
                      },
                    ])
                  }
                >
                  Adicionar proprietário
                </Botao>
              </div>
            </div>

            {linhasProp.map((linha) => (
              <div key={linha.key} className="bloco-sutil pilha-sm">
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <div className="lista-acoes">
                    <Botao
                      tamanho="sm"
                      variante={linha.modo === "existente" ? "primario" : "secundario"}
                      onClick={() => atualizarLinha(linha.key, { modo: "existente" })}
                    >
                      Proprietário existente
                    </Botao>
                    <Botao
                      tamanho="sm"
                      variante={linha.modo === "inline" ? "primario" : "secundario"}
                      onClick={() => atualizarLinha(linha.key, { modo: "inline" })}
                    >
                      Novo cadastro
                    </Botao>
                  </div>
                  {linhasProp.length > 1 ? (
                    <Botao
                      tamanho="sm"
                      variante="fantasma"
                      aria-label="Remover proprietário"
                      onClick={() =>
                        setLinhasProp((prev) => prev.filter((x) => x.key !== linha.key))
                      }
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </Botao>
                  ) : null}
                </div>

                {linha.modo === "existente" ? (
                  <CampoForm
                    rotulo="Selecionar proprietário"
                    renderControle={({ id: cid }) => (
                      <select
                        id={cid}
                        className="campo-input"
                        value={linha.pessoaId}
                        onChange={(e) => atualizarLinha(linha.key, { pessoaId: e.target.value })}
                      >
                        <option value="">Escolha um proprietário...</option>
                        {pessoas.map((p) => (
                          <option key={p.id} value={String(p.id)}>
                            {p.codigo} - {p.nome}
                          </option>
                        ))}
                      </select>
                    )}
                  />
                ) : (
                  <div className="form-grade form-grade-2">
                    <CampoForm
                      rotulo="Nome do proprietário"
                      obrigatorio
                      renderControle={({ id: cid }) => (
                        <input
                          id={cid}
                          type="text"
                          className="campo-input"
                          value={linha.inlineNome}
                          onChange={(e) =>
                            atualizarLinha(linha.key, { inlineNome: e.target.value })
                          }
                        />
                      )}
                    />
                    <CampoForm
                      rotulo="Tipo de proprietário"
                      renderControle={({ id: cid }) => (
                        <select
                          id={cid}
                          className="campo-input"
                          value={linha.inlineTipo}
                          onChange={(e) =>
                            atualizarLinha(linha.key, { inlineTipo: e.target.value as TipoPessoa })
                          }
                        >
                          <option value="PF">PF</option>
                          <option value="PJ">PJ</option>
                        </select>
                      )}
                    />
                    <CampoForm
                      rotulo="CPF ou CNPJ (opcional se pendente)"
                      renderControle={({ id: cid }) => (
                        <input
                          id={cid}
                          type="text"
                          className="campo-input"
                          value={linha.inlineDocumento}
                          onChange={(e) =>
                            atualizarLinha(linha.key, { inlineDocumento: e.target.value })
                          }
                        />
                      )}
                    />
                    <CampoForm
                      rotulo="Telefone (opcional se pendente)"
                      renderControle={({ id: cid }) => (
                        <input
                          id={cid}
                          type="text"
                          className="campo-input"
                          value={linha.inlineContato}
                          onChange={(e) =>
                            atualizarLinha(linha.key, { inlineContato: e.target.value })
                          }
                        />
                      )}
                    />
                  </div>
                )}

                <CampoForm
                  rotulo="Cota (%)"
                  obrigatorio
                  renderControle={({ id: cid }) => (
                    <input
                      id={cid}
                      type="text"
                      className="campo-input"
                      value={linha.cotaTexto}
                      onChange={(e) => atualizarLinha(linha.key, { cotaTexto: e.target.value })}
                    />
                  )}
                />
              </div>
            ))}
          </FormSecao>
        ) : null}
      </FormGrade>
    </section>
  );
}

type CriarImovelInputPayload =
  | { pessoa_id: number; cota_pb: number }
  | {
      cota_pb: number;
      nova_pessoa: {
        tipo_pessoa: TipoPessoa;
        nome: string;
        cpf_cnpj: string | null;
        telefone: string | null;
        papel_principal: "proprietario";
        pendente: boolean;
        emails_extras: string[];
        campos: Record<string, unknown>;
      };
    };

function CampoCaracteristicaForm({
  campo,
  valor,
  onMudar,
}: {
  campo: CampoCaracteristica;
  valor: string;
  onMudar: (v: string) => void;
}) {
  return (
    <CampoForm
      rotulo={campo.rotulo}
      linhaCheia={campo.tipo === "texto_longo"}
      renderControle={({ id: cid }) =>
        campo.tipo === "opcoes" ? (
          <select
            id={cid}
            className="campo-input"
            value={valor}
            onChange={(e) => onMudar(e.target.value)}
          >
            <option value="">Não informado</option>
            {campo.opcoes?.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        ) : campo.tipo === "texto_longo" ? (
          <textarea
            id={cid}
            rows={3}
            maxLength={2000}
            className="campo-input"
            style={{ height: "auto", padding: "8px 10px" }}
            value={valor}
            onChange={(e) => onMudar(e.target.value)}
          />
        ) : (
          <input
            id={cid}
            type={campo.tipo === "numero" ? "number" : "text"}
            className="campo-input"
            value={valor}
            onChange={(e) => onMudar(e.target.value)}
          />
        )
      }
    />
  );
}
