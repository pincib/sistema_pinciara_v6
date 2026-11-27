import {
  CriarPessoaSchema,
  PAPEIS_PESSOA,
  type PapelPessoa,
  TIPOS_PESSOA,
  type TipoPessoa,
} from "@pinciara/shared";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { ErroApiCliente, type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";
import { formatarDataHoraPtBr } from "../design/formatadores.js";
import {
  Botao,
  CampoForm,
  ConfirmacaoDialog,
  EstadoTela,
  FaixaPendencia,
  FormGrade,
  FormSecao,
  SeloStatus,
  useToast,
} from "../design/index.js";
import { NotasVinculadasSecao } from "../produtividade/NotasVinculadasSecao.js";
import {
  adicionarPapelPessoaApi,
  apagarPessoaApi,
  atualizarPessoaApi,
  avaliarPrestadorApi,
  buscarPessoaApi,
  concluirPessoaApi,
  criarPessoaApi,
  listarLinhaTempoPessoaApi,
  type PessoaDto,
  removerPapelPessoaApi,
} from "./cadastrosApi.js";

export function PessoaFichaPage({ sessao }: { sessao: RespostaSessao }) {
  const { id } = useParams<{ id?: string }>();
  const ehNova = !id || id === "nova";
  const navigate = useNavigate();
  const { notificar } = useToast();
  const podeEscrever = temPermissaoSessao(sessao, "cadastros", "escrever");
  const podeGerenciar = temPermissaoSessao(sessao, "cadastros", "gerenciar");

  const [pessoa, setPessoa] = useState<PessoaDto | null>(null);
  const [carregando, setCarregando] = useState(!ehNova);
  const [erro, setErro] = useState<string | null>(null);

  const [tipoPessoa, setTipoPessoa] = useState<TipoPessoa>("PF");
  const [nome, setNome] = useState("");
  const [cpfCnpj, setCpfCnpj] = useState("");
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [papelPrincipal, setPapelPrincipal] = useState<PapelPessoa>("proprietario");
  const [pendente, setPendente] = useState(false);

  const [pixChave, setPixChave] = useState("");
  const [creci, setCreci] = useState("");
  const [ramo, setRamo] = useState("");
  const [servicoPrestado, setServicoPrestado] = useState("");
  const [imovelRefId, setImovelRefId] = useState("");
  const [portalOrigemId, setPortalOrigemId] = useState("");

  const [novoPapel, setNovoPapel] = useState<PapelPessoa>("fornecedor");
  const [notaAvaliacao, setNotaAvaliacao] = useState("5");
  const [comentarioAvaliacao, setComentarioAvaliacao] = useState("");
  const [timeline, setTimeline] = useState<
    Array<{ tipo: string; titulo: string; data: string; referencia_id?: number }>
  >([]);
  const [salvando, setSalvando] = useState(false);
  const [confirmarExcluir, setConfirmarExcluir] = useState(false);

  const preencherDeDto = useCallback((p: PessoaDto) => {
    setPessoa(p);
    setTipoPessoa(p.tipo_pessoa);
    setNome(p.nome);
    setCpfCnpj(p.cpf_cnpj ?? "");
    setTelefone(p.telefone ?? "");
    setEmail(p.email ?? "");
    setPapelPrincipal(p.papel_principal);
    setPendente(p.pendente);
    setPixChave(p.dados_proprietario?.pix_chave ?? "");
    setCreci(p.dados_corretor?.creci ?? "");
    setRamo(p.dados_fornecedor?.ramo ?? "");
    setServicoPrestado(p.dados_prestador?.servico_prestado ?? "");
    setImovelRefId(
      p.dados_inquilino?.imovel_referencia_id ? String(p.dados_inquilino.imovel_referencia_id) : "",
    );
    setPortalOrigemId(
      p.dados_inquilino?.portal_origem_id ? String(p.dados_inquilino.portal_origem_id) : "",
    );
  }, []);

  const carregar = useCallback(async () => {
    if (ehNova || !id) {
      return;
    }
    setCarregando(true);
    setErro(null);
    try {
      const idNum = Number.parseInt(id, 10);
      const [p, hist] = await Promise.all([
        buscarPessoaApi(idNum),
        listarLinhaTempoPessoaApi(idNum).catch(() => []),
      ]);
      preencherDeDto(p);
      setTimeline(hist);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar pessoa.");
    } finally {
      setCarregando(false);
    }
  }, [ehNova, id, preencherDeDto]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function salvarPessoa(evento: FormEvent): Promise<void> {
    evento.preventDefault();
    setErro(null);

    if (ehNova) {
      const parsed = CriarPessoaSchema.safeParse({
        tipo_pessoa: tipoPessoa,
        nome,
        cpf_cnpj: cpfCnpj.trim() || null,
        telefone: telefone.trim() || null,
        email: email.trim() || null,
        papel_principal: papelPrincipal,
        pendente,
        dados_proprietario:
          papelPrincipal === "proprietario" ? { pix_chave: pixChave.trim() || null } : undefined,
        dados_corretor: papelPrincipal === "corretor" ? { creci: creci.trim() || null } : undefined,
        dados_fornecedor:
          papelPrincipal === "fornecedor" ? { ramo: ramo.trim() || null } : undefined,
        dados_prestador:
          papelPrincipal === "prestador"
            ? { servico_prestado: servicoPrestado.trim() || null }
            : undefined,
        dados_inquilino:
          papelPrincipal === "inquilino"
            ? {
                imovel_referencia_id: Number.parseInt(imovelRefId || "0", 10),
                portal_origem_id: Number.parseInt(portalOrigemId || "0", 10),
              }
            : undefined,
      });

      if (!parsed.success) {
        setErro(parsed.error.issues[0]?.message ?? "Dados inválidos.");
        return;
      }

      setSalvando(true);
      try {
        const criada = await criarPessoaApi(parsed.data);
        notificar("sucesso", `Pessoa ${criada.codigo} cadastrada.`);
        navigate(`/cadastros/pessoas/${criada.id}`);
      } catch (causa) {
        setErro(causa instanceof ErroApiCliente ? causa.message : "Falha ao criar pessoa.");
      } finally {
        setSalvando(false);
      }
      return;
    }

    if (!pessoa) {
      return;
    }
    setSalvando(true);
    try {
      const atualizada = await atualizarPessoaApi(pessoa.id, {
        versao: pessoa.versao,
        nome,
        telefone: telefone.trim() || null,
        email: email.trim() || null,
        ...(cpfCnpj.trim() && !cpfCnpj.includes("*") ? { cpf_cnpj: cpfCnpj.trim() } : {}),
      });
      preencherDeDto(atualizada);
      notificar("sucesso", "Cadastro atualizado.");
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Falha ao atualizar pessoa.");
    } finally {
      setSalvando(false);
    }
  }

  async function adicionarPapel(): Promise<void> {
    if (!pessoa) {
      return;
    }
    try {
      const atualizada = await adicionarPapelPessoaApi(pessoa.id, { papel: novoPapel });
      preencherDeDto(atualizada);
      notificar("sucesso", `Papel "${novoPapel}" adicionado.`);
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao adicionar papel.",
      );
    }
  }

  async function removerPapel(p: PapelPessoa): Promise<void> {
    if (!pessoa) {
      return;
    }
    try {
      const atualizada = await removerPapelPessoaApi(pessoa.id, p);
      preencherDeDto(atualizada);
      notificar("sucesso", `Papel "${p}" removido.`);
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao remover papel.");
    }
  }

  async function registrarAvaliacao(evento: FormEvent): Promise<void> {
    evento.preventDefault();
    if (!pessoa) {
      return;
    }
    try {
      await avaliarPrestadorApi(pessoa.id, {
        nota: Number.parseInt(notaAvaliacao, 10) || 5,
        comentario: comentarioAvaliacao.trim() || null,
      });
      setComentarioAvaliacao("");
      notificar("sucesso", "Avaliação do prestador registrada.");
      void carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Falha na avaliação.");
    }
  }

  async function concluirCadastro(): Promise<void> {
    if (!pessoa) {
      return;
    }
    try {
      const atualizada = await concluirPessoaApi(pessoa.id, pessoa.versao);
      preencherDeDto(atualizada);
      notificar("sucesso", "Cadastro concluído.");
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Falha ao concluir.");
    }
  }

  async function excluirPessoa(): Promise<void> {
    if (!pessoa) {
      return;
    }
    try {
      await apagarPessoaApi(pessoa.id);
      notificar("sucesso", "Pessoa movida para a lixeira.");
      navigate("/cadastros/pessoas");
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Falha ao excluir.");
    } finally {
      setConfirmarExcluir(false);
    }
  }

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Carregando ficha de pessoa..." />;
  }
  if (!ehNova && !pessoa && erro) {
    return <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />;
  }

  return (
    <section aria-labelledby="titulo-ficha-pessoa">
      <header className="lista-cabecalho" style={{ marginBottom: 16 }}>
        <div>
          <h1 id="titulo-ficha-pessoa" className="titulo-pagina" style={{ margin: 0 }}>
            {ehNova ? "Nova pessoa" : `${pessoa?.codigo ?? ""} - ${pessoa?.nome ?? ""}`}
          </h1>
          {pessoa ? (
            <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
              {pessoa.papeis.map((pp) => (
                <SeloStatus key={pp} tom="info" texto={pp} />
              ))}
              {pessoa.pendente ? <SeloStatus tom="aviso" texto="Pendente" /> : null}
            </div>
          ) : null}
        </div>
        <div className="lista-acoes">
          {podeEscrever && pessoa?.pendente ? (
            <Botao variante="primario" onClick={() => void concluirCadastro()}>
              Concluir cadastro
            </Botao>
          ) : null}
          {podeGerenciar && pessoa ? (
            <Botao variante="perigo" onClick={() => setConfirmarExcluir(true)}>
              Mover para lixeira
            </Botao>
          ) : null}
        </div>
      </header>

      {pessoa?.pendente ? (
        <div style={{ marginBottom: 12 }}>
          <FaixaPendencia mensagem="Cadastro marcado como pendente. Complete CPF/CNPJ e contato antes de concluir." />
        </div>
      ) : null}

      {erro ? (
        <div className="faixa faixa-erro" role="alert" style={{ marginBottom: 12 }}>
          {erro}
        </div>
      ) : null}

      <FormGrade
        ariaLabel="Formulário de pessoa"
        textoSalvar={ehNova ? "Cadastrar pessoa" : "Salvar alterações"}
        salvando={salvando}
        ocultarSalvar={!ehNova && !podeEscrever}
        onCancelar={() => navigate("/cadastros/pessoas")}
        onSubmit={(e) => void salvarPessoa(e)}
      >
        <FormSecao titulo="Identificação e contato" colunas={2}>
          <CampoForm
            rotulo="Nome / Razão social"
            obrigatorio
            renderControle={({ id: cid, required }) => (
              <input
                id={cid}
                type="text"
                className="campo-input"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required={required}
              />
            )}
          />
          {ehNova ? (
            <CampoForm
              rotulo="Tipo de pessoa"
              renderControle={({ id: cid }) => (
                <select
                  id={cid}
                  className="campo-input"
                  value={tipoPessoa}
                  onChange={(e) => setTipoPessoa(e.target.value as TipoPessoa)}
                >
                  {TIPOS_PESSOA.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              )}
            />
          ) : null}
          <CampoForm
            rotulo="CPF / CNPJ"
            renderControle={({ id: cid }) => (
              <input
                id={cid}
                type="text"
                className="campo-input"
                value={cpfCnpj}
                onChange={(e) => setCpfCnpj(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="Telefone"
            renderControle={({ id: cid }) => (
              <input
                id={cid}
                type="tel"
                className="campo-input"
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="E-mail"
            renderControle={({ id: cid }) => (
              <input
                id={cid}
                type="email"
                className="campo-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}
          />
          {ehNova ? (
            <CampoForm
              rotulo="Papel principal"
              renderControle={({ id: cid }) => (
                <select
                  id={cid}
                  className="campo-input"
                  value={papelPrincipal}
                  onChange={(e) => setPapelPrincipal(e.target.value as PapelPessoa)}
                >
                  {PAPEIS_PESSOA.map((pp) => (
                    <option key={pp} value={pp}>
                      {pp}
                    </option>
                  ))}
                </select>
              )}
            />
          ) : null}
          {ehNova ? (
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, paddingTop: 22 }}>
              <input
                type="checkbox"
                checked={pendente}
                onChange={(e) => setPendente(e.target.checked)}
              />
              <span>Salvar como pendente</span>
            </label>
          ) : null}
        </FormSecao>

        {ehNova && papelPrincipal === "proprietario" ? (
          <FormSecao titulo="Dados bancários (Proprietário)" colunas={2}>
            <CampoForm
              rotulo="Chave PIX"
              renderControle={({ id: cid }) => (
                <input
                  id={cid}
                  type="text"
                  className="campo-input"
                  value={pixChave}
                  onChange={(e) => setPixChave(e.target.value)}
                />
              )}
            />
          </FormSecao>
        ) : null}
        {ehNova && papelPrincipal === "inquilino" ? (
          <FormSecao titulo="Vínculo obrigatório (Inquilino)" colunas={2}>
            <CampoForm
              rotulo="ID imóvel de referência"
              obrigatorio
              renderControle={({ id: cid }) => (
                <input
                  id={cid}
                  type="number"
                  className="campo-input"
                  value={imovelRefId}
                  onChange={(e) => setImovelRefId(e.target.value)}
                />
              )}
            />
            <CampoForm
              rotulo="ID portal de origem"
              obrigatorio
              renderControle={({ id: cid }) => (
                <input
                  id={cid}
                  type="number"
                  className="campo-input"
                  value={portalOrigemId}
                  onChange={(e) => setPortalOrigemId(e.target.value)}
                />
              )}
            />
          </FormSecao>
        ) : null}
        {ehNova && papelPrincipal === "corretor" ? (
          <FormSecao titulo="Dados do corretor" colunas={2}>
            <CampoForm
              rotulo="CRECI"
              renderControle={({ id: cid }) => (
                <input
                  id={cid}
                  type="text"
                  className="campo-input"
                  value={creci}
                  onChange={(e) => setCreci(e.target.value)}
                />
              )}
            />
          </FormSecao>
        ) : null}
        {ehNova && papelPrincipal === "fornecedor" ? (
          <FormSecao titulo="Dados do fornecedor" colunas={2}>
            <CampoForm
              rotulo="Ramo"
              renderControle={({ id: cid }) => (
                <input
                  id={cid}
                  type="text"
                  className="campo-input"
                  value={ramo}
                  onChange={(e) => setRamo(e.target.value)}
                />
              )}
            />
          </FormSecao>
        ) : null}
        {ehNova && papelPrincipal === "prestador" ? (
          <FormSecao titulo="Dados do prestador" colunas={2}>
            <CampoForm
              rotulo="Serviço prestado"
              renderControle={({ id: cid }) => (
                <input
                  id={cid}
                  type="text"
                  className="campo-input"
                  value={servicoPrestado}
                  onChange={(e) => setServicoPrestado(e.target.value)}
                />
              )}
            />
          </FormSecao>
        ) : null}
      </FormGrade>

      {pessoa ? (
        <div style={{ display: "grid", gap: 16, marginTop: 20 }}>
          <section className="cartao" aria-label="Gestão de papéis">
            <h2 className="titulo-pagina">Papéis da pessoa</h2>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
              {pessoa.papeis.map((pp) => (
                <div key={pp} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <SeloStatus tom="info" texto={pp} />
                  {podeEscrever && pp !== pessoa.papel_principal ? (
                    <Botao tamanho="sm" onClick={() => void removerPapel(pp)}>
                      Remover {pp}
                    </Botao>
                  ) : null}
                </div>
              ))}
            </div>
            {podeEscrever ? (
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <select
                  aria-label="Selecionar papel para adicionar"
                  className="campo-input"
                  style={{ width: 220 }}
                  value={novoPapel}
                  onChange={(e) => setNovoPapel(e.target.value as PapelPessoa)}
                >
                  {PAPEIS_PESSOA.filter((pp) => !pessoa.papeis.includes(pp)).map((pp) => (
                    <option key={pp} value={pp}>
                      {pp}
                    </option>
                  ))}
                </select>
                <Botao onClick={() => void adicionarPapel()}>Adicionar papel</Botao>
              </div>
            ) : null}
          </section>

          {pessoa.papeis.includes("prestador") && podeEscrever ? (
            <section className="cartao" aria-label="Avaliação de prestador">
              <h2 className="titulo-pagina">Avaliação de prestador</h2>
              <form
                onSubmit={(e) => void registrarAvaliacao(e)}
                style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}
              >
                <CampoForm
                  rotulo="Nota (1 a 5)"
                  renderControle={({ id: cid }) => (
                    <select
                      id={cid}
                      className="campo-input"
                      value={notaAvaliacao}
                      onChange={(e) => setNotaAvaliacao(e.target.value)}
                    >
                      <option value="5">5 - Excelente</option>
                      <option value="4">4 - Bom</option>
                      <option value="3">3 - Regular</option>
                      <option value="2">2 - Ruim</option>
                      <option value="1">1 - Crítico</option>
                    </select>
                  )}
                />
                <CampoForm
                  rotulo="Comentário da avaliação"
                  renderControle={({ id: cid }) => (
                    <input
                      id={cid}
                      type="text"
                      className="campo-input"
                      value={comentarioAvaliacao}
                      onChange={(e) => setComentarioAvaliacao(e.target.value)}
                    />
                  )}
                />
                <Botao type="submit" variante="primario">
                  Registrar avaliação
                </Botao>
              </form>
            </section>
          ) : null}

          <section className="cartao" aria-label="Linha do tempo da pessoa">
            <h2 className="titulo-pagina">Linha do tempo</h2>
            {timeline.length === 0 ? (
              <p className="texto-apoio">Sem eventos registrados até o momento.</p>
            ) : (
              <ul>
                {timeline.map((ev) => (
                  <li key={`${ev.tipo}-${ev.data}-${ev.referencia_id ?? ev.titulo}`}>
                    <strong>{ev.tipo}:</strong> {ev.titulo} ({formatarDataHoraPtBr(ev.data)})
                  </li>
                ))}
              </ul>
            )}
          </section>

          {pessoa ? <NotasVinculadasSecao vinculo={{ pessoa_id: pessoa.id }} /> : null}
        </div>
      ) : null}

      <ConfirmacaoDialog
        aberto={confirmarExcluir}
        titulo="Mover pessoa para lixeira"
        mensagem={`Enviar "${pessoa?.nome ?? ""}" para a lixeira?`}
        destrutiva
        onConfirmar={() => void excluirPessoa()}
        onCancelar={() => setConfirmarExcluir(false)}
      />
    </section>
  );
}
