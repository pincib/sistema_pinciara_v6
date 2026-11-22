import {
  formatarReais,
  INDICES_REAJUSTE,
  type IndiceReajuste,
  STATUS_CONTRATO,
  type StatusContrato,
} from "@pinciara/shared";
import { Download, Plus } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ErroApiCliente, type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";
import { exportarListagemArquivo, textoPercentualParaPb } from "../cadastros/cadastrosApi.js";
import {
  Botao,
  CampoForm,
  ComoFunciona,
  Drawer,
  EstadoTela,
  FormSecao,
  PaginaLista,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../design/index.js";
import {
  atualizarModeloContratoApi,
  type ContratoAReajustarDto,
  type ContratoDto,
  criarIndiceEconomicoApi,
  type IndiceEconomicoDto,
  listarAReajustarApi,
  listarContratosApi,
  listarIndicesEconomicosApi,
  listarModelosContratoApi,
  listarPendenciasGarantiaApi,
  type ModeloContratoDto,
  type PendenciaGarantiaDto,
} from "./contratosApi.js";

const ABAS_CONTRATOS = [
  { id: "contratos", rotulo: "Contratos" },
  { id: "reajustes", rotulo: "Reajustes (60 dias)" },
  { id: "garantias", rotulo: "Pendências de garantia" },
  { id: "modelos", rotulo: "Modelos de contrato" },
] as const;

export function ContratosListPage({ sessao }: { sessao: RespostaSessao }) {
  const navigate = useNavigate();
  const { notificar } = useToast();
  const podeEscrever = temPermissaoSessao(sessao, "contratos", "escrever");
  const podeGerenciar = temPermissaoSessao(sessao, "contratos", "gerenciar");

  const [aba, setAba] = useState<"contratos" | "reajustes" | "garantias" | "modelos">("contratos");
  const [busca, setBusca] = useState("");
  const [statusFiltro, setStatusFiltro] = useState<StatusContrato | "">("");

  const [contratos, setContratos] = useState<ContratoDto[]>([]);
  const [aReajustar, setAReajustar] = useState<ContratoAReajustarDto[]>([]);
  const [indices, setIndices] = useState<IndiceEconomicoDto[]>([]);
  const [pendencias, setPendencias] = useState<PendenciaGarantiaDto[]>([]);
  const [modelos, setModelos] = useState<ModeloContratoDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [drawerIndice, setDrawerIndice] = useState(false);
  const [novoIndNome, setNovoIndNome] = useState<IndiceReajuste>("IGP-M");
  const [novoIndComp, setNovoIndComp] = useState("2026-11");
  const [novoIndVarPct, setNovoIndVarPct] = useState("0,50");

  const [modeloEditando, setModeloEditando] = useState<ModeloContratoDto | null>(null);
  const [modeloTitulo, setModeloTitulo] = useState("");
  const [modeloTexto, setModeloTexto] = useState("");

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [cRes, rRes, indRes, pendRes, modRes] = await Promise.all([
        listarContratosApi({
          q: busca.trim() || undefined,
          status: statusFiltro || undefined,
        }),
        listarAReajustarApi(60).catch(() => ({ dados: [] as ContratoAReajustarDto[] })),
        listarIndicesEconomicosApi().catch(() => [] as IndiceEconomicoDto[]),
        listarPendenciasGarantiaApi().catch(() => [] as PendenciaGarantiaDto[]),
        listarModelosContratoApi().catch(() => [] as ModeloContratoDto[]),
      ]);
      setContratos(cRes.dados ?? []);
      setAReajustar(rRes.dados ?? []);
      setIndices(indRes);
      setPendencias(pendRes);
      setModelos(modRes);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao listar contratos.");
    } finally {
      setCarregando(false);
    }
  }, [busca, statusFiltro]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function criarIndice(evento: FormEvent): Promise<void> {
    evento.preventDefault();
    const pb = textoPercentualParaPb(novoIndVarPct);
    if (pb === null) {
      notificar("erro", "Variação percentual inválida (ex.: 0,50).");
      return;
    }
    try {
      await criarIndiceEconomicoApi({
        indice: novoIndNome,
        competencia: novoIndComp,
        variacao_pb: pb,
      });
      notificar("sucesso", "Índice econômico lançado.");
      setDrawerIndice(false);
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Falha ao lançar índice.",
      );
    }
  }

  async function salvarModelo(restaurarOriginal = false): Promise<void> {
    if (!modeloEditando) {
      return;
    }
    try {
      await atualizarModeloContratoApi(modeloEditando.id, {
        ...(restaurarOriginal
          ? { restaurar_original: true }
          : { titulo: modeloTitulo, texto: modeloTexto, restaurar_original: false }),
      });
      notificar("sucesso", "Modelo atualizado com nova versão.");
      setModeloEditando(null);
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao salvar modelo.");
    }
  }

  return (
    <section aria-labelledby="titulo-contratos-mod">
      <ComoFunciona
        chaveArmazenamento="contratos"
        titulo="Fluxo de contratos e reajustes"
        resumo="Todo contrato vincula imóvel ativo, inquilinos somando 100% e garantia antes de gerar cobranças."
        passos={[
          "1. Crie o contrato em Rascunho definindo imóvel, cotas dos inquilinos (100%), aluguel, índice e taxa de administração.",
          "2. Registre a garantia (fiador, seguro-fiança, título ou caução) e ative para liberar cobranças mensais e pro rata.",
          "3. Acompanhe reajustes próximos em 60 dias com emissão de carta PDF e simule rescisões na ficha do contrato.",
        ]}
        linkAjuda="/ajuda"
      />
      <div role="tablist" aria-label="Seções de contratos" className="admin-tabs">
        {ABAS_CONTRATOS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={aba === item.id}
            className="admin-tab-btn"
            onClick={() => setAba(item.id)}
          >
            {item.rotulo}
          </button>
        ))}
      </div>

      {aba === "contratos" ? (
        <PaginaLista
          titulo="Contratos"
          acoes={
            <>
              <Botao
                variante="secundario"
                icone={<Download size={15} aria-hidden="true" />}
                onClick={() => void exportarListagemArquivo("contratos", "csv", busca)}
              >
                Exportar CSV
              </Botao>
              <Botao
                variante="secundario"
                onClick={() => void exportarListagemArquivo("contratos", "pdf", busca)}
              >
                Exportar PDF
              </Botao>
              {podeEscrever ? (
                <Botao
                  variante="primario"
                  icone={<Plus size={15} aria-hidden="true" />}
                  onClick={() => navigate("/contratos/novo")}
                >
                  Novo contrato
                </Botao>
              ) : null}
            </>
          }
          busca={{
            valor: busca,
            rotulo: "Buscar contrato",
            placeholder: "Código CT, imóvel ou inquilino...",
            onMudar: setBusca,
          }}
          filtrosExtras={
            <select
              aria-label="Filtrar status do contrato"
              className="campo-input"
              value={statusFiltro}
              onChange={(e) => setStatusFiltro(e.target.value as StatusContrato | "")}
            >
              <option value="">Todos os status</option>
              {STATUS_CONTRATO.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          }
        >
          {carregando ? (
            <EstadoTela estado="carregando" titulo="Carregando contratos..." />
          ) : erro ? (
            <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
          ) : contratos.length === 0 ? (
            <EstadoTela
              estado="vazio"
              titulo="Ainda não há contratos cadastrados"
              descricao="Cadastre um contrato ou ajuste os filtros da listagem."
              acao={
                podeEscrever ? (
                  <Botao variante="secundario" onClick={() => navigate("/contratos/novo")}>
                    Cadastrar contrato
                  </Botao>
                ) : undefined
              }
            />
          ) : (
            <TabelaDados
              legenda="Listagem de contratos"
              linhas={contratos}
              obterId={(c) => c.id}
              colunas={[
                {
                  chave: "codigo",
                  titulo: "Código",
                  renderizar: (c) => (
                    <Link
                      to={`/contratos/${c.id}`}
                      style={{ color: "var(--primary)", fontWeight: 600 }}
                    >
                      {c.codigo}
                    </Link>
                  ),
                },
                {
                  chave: "imovel",
                  titulo: "Imóvel",
                  renderizar: (c) => `${c.imovel_codigo} - ${c.imovel_endereco}`,
                },
                {
                  chave: "aluguel",
                  titulo: "Aluguel",
                  numerica: true,
                  renderizar: (c) => formatarReais(BigInt(c.aluguel_centavos)),
                },
                { chave: "indice", titulo: "Índice", renderizar: (c) => c.indice_reajuste },
                {
                  chave: "status",
                  titulo: "Status",
                  renderizar: (c) => (
                    <SeloStatus
                      tom={
                        c.status === "ativo" ? "ok" : c.status === "pendente" ? "aviso" : "neutro"
                      }
                      texto={c.status}
                    />
                  ),
                },
              ]}
            />
          )}
        </PaginaLista>
      ) : aba === "reajustes" ? (
        <div style={{ display: "grid", gap: 18 }}>
          <section className="cartao" aria-label="Contratos a reajustar nos próximos 60 dias">
            <h1 id="titulo-contratos-mod" className="titulo-pagina">
              Projeção de reajustes (próximos 60 dias)
            </h1>
            {aReajustar.length === 0 ? (
              <EstadoTela estado="vazio" titulo="Nenhum reajuste previsto em 60 dias" />
            ) : (
              <TabelaDados
                legenda="Contratos próximos do aniversário de reajuste"
                linhas={aReajustar}
                obterId={(r) => r.contrato_id}
                colunas={[
                  {
                    chave: "contrato",
                    titulo: "Contrato",
                    renderizar: (r) => (
                      <Link to={`/contratos/${r.contrato_id}`}>{r.contrato_codigo}</Link>
                    ),
                  },
                  { chave: "imovel", titulo: "Imóvel", renderizar: (r) => r.imovel_codigo },
                  {
                    chave: "aniversario",
                    titulo: "Próximo aniversário",
                    renderizar: (r) => r.proximo_aniversario,
                  },
                  { chave: "indice", titulo: "Índice", renderizar: (r) => r.indice_reajuste },
                  {
                    chave: "valor",
                    titulo: "Aluguel atual",
                    numerica: true,
                    renderizar: (r) => formatarReais(BigInt(r.aluguel_atual_centavos)),
                  },
                ]}
              />
            )}
          </section>

          <section className="cartao" aria-label="Índices econômicos">
            <div className="lista-cabecalho" style={{ marginBottom: 12 }}>
              <h2 className="titulo-pagina" style={{ margin: 0 }}>
                Índices econômicos
              </h2>
              {podeGerenciar ? (
                <Botao variante="primario" onClick={() => setDrawerIndice(true)}>
                  Novo índice
                </Botao>
              ) : null}
            </div>
            <TabelaDados
              legenda="Histórico de índices cadastrados"
              linhas={indices}
              obterId={(i) => i.id}
              colunas={[
                { chave: "indice", titulo: "Índice", renderizar: (i) => i.indice },
                { chave: "competencia", titulo: "Competência", renderizar: (i) => i.competencia },
                {
                  chave: "variacao",
                  titulo: "Variação (pb)",
                  numerica: true,
                  renderizar: (i) => String(i.variacao_pb),
                },
              ]}
            />
          </section>
        </div>
      ) : aba === "garantias" ? (
        <section className="cartao" aria-label="Pendências de garantia">
          <h1 id="titulo-contratos-mod" className="titulo-pagina">
            Contratos com garantia pendente
          </h1>
          {pendencias.length === 0 ? (
            <EstadoTela estado="vazio" titulo="Nenhuma pendência de garantia" />
          ) : (
            <TabelaDados
              legenda="Contratos sem garantia definida"
              linhas={pendencias}
              obterId={(p) => p.contrato_id}
              colunas={[
                {
                  chave: "contrato",
                  titulo: "Contrato",
                  renderizar: (p) => (
                    <Link to={`/contratos/${p.contrato_id}`}>{p.contrato_codigo}</Link>
                  ),
                },
                { chave: "imovel", titulo: "Imóvel", renderizar: (p) => p.imovel_codigo },
                { chave: "motivo", titulo: "Pendência", renderizar: (p) => p.motivo },
              ]}
            />
          )}
        </section>
      ) : (
        <section className="cartao" aria-label="Modelos de contrato">
          <h1 id="titulo-contratos-mod" className="titulo-pagina">
            Modelos editáveis de contrato
          </h1>
          {modelos.length === 0 ? (
            <EstadoTela estado="vazio" titulo="Nenhum modelo cadastrado" />
          ) : (
            <TabelaDados
              legenda="Modelos de documentos contratuais"
              linhas={modelos}
              obterId={(m) => m.id}
              colunas={[
                { chave: "codigo", titulo: "Código", renderizar: (m) => m.codigo },
                { chave: "titulo", titulo: "Título", renderizar: (m) => m.titulo },
                {
                  chave: "versao",
                  titulo: "Versão",
                  numerica: true,
                  renderizar: (m) => `v${m.versao_atual}`,
                },
                {
                  chave: "acao",
                  titulo: "Ações",
                  renderizar: (m) =>
                    podeGerenciar ? (
                      <Botao
                        tamanho="sm"
                        onClick={() => {
                          setModeloEditando(m);
                          setModeloTitulo(m.titulo);
                          setModeloTexto(m.texto);
                        }}
                      >
                        Editar modelo
                      </Botao>
                    ) : (
                      "Somente leitura"
                    ),
                },
              ]}
            />
          )}
        </section>
      )}

      <Drawer
        aberto={drawerIndice}
        titulo="Cadastrar índice econômico"
        onFechar={() => setDrawerIndice(false)}
      >
        <form onSubmit={(e) => void criarIndice(e)}>
          <FormSecao titulo="Competência e variação" colunas={1}>
            <CampoForm
              rotulo="Índice"
              renderControle={({ id }) => (
                <select
                  id={id}
                  className="campo-input"
                  value={novoIndNome}
                  onChange={(e) => setNovoIndNome(e.target.value as IndiceReajuste)}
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
              rotulo="Competência (AAAA-MM)"
              obrigatorio
              renderControle={({ id }) => (
                <input
                  id={id}
                  type="text"
                  className="campo-input"
                  value={novoIndComp}
                  onChange={(e) => setNovoIndComp(e.target.value)}
                />
              )}
            />
            <CampoForm
              rotulo="Variação (%)"
              obrigatorio
              renderControle={({ id }) => (
                <input
                  id={id}
                  type="text"
                  className="campo-input"
                  value={novoIndVarPct}
                  onChange={(e) => setNovoIndVarPct(e.target.value)}
                />
              )}
            />
          </FormSecao>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao variante="secundario" onClick={() => setDrawerIndice(false)}>
              Cancelar
            </Botao>
            <Botao type="submit" variante="primario">
              Salvar índice
            </Botao>
          </div>
        </form>
      </Drawer>

      <Drawer
        aberto={Boolean(modeloEditando)}
        titulo={`Editar modelo ${modeloEditando?.codigo ?? ""}`}
        onFechar={() => setModeloEditando(null)}
      >
        <FormSecao titulo="Conteúdo do modelo" colunas={1}>
          <CampoForm
            rotulo="Título"
            renderControle={({ id }) => (
              <input
                id={id}
                type="text"
                className="campo-input"
                value={modeloTitulo}
                onChange={(e) => setModeloTitulo(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="Texto com variáveis"
            renderControle={({ id }) => (
              <textarea
                id={id}
                rows={8}
                className="campo-input"
                style={{ height: "auto", padding: "8px 10px" }}
                value={modeloTexto}
                onChange={(e) => setModeloTexto(e.target.value)}
              />
            )}
          />
        </FormSecao>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
          <Botao variante="secundario" onClick={() => void salvarModelo(true)}>
            Restaurar original
          </Botao>
          <Botao variante="primario" onClick={() => void salvarModelo(false)}>
            Salvar nova versão
          </Botao>
        </div>
      </Drawer>
    </section>
  );
}
