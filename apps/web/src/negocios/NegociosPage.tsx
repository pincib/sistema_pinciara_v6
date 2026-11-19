import { type ColunaAtualizacaoBimestral, formatarPontosBase } from "@pinciara/shared";
import { RefreshCw, UserCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { ErroApiCliente, type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";
import { formatarDataPtBr } from "../design/formatadores.js";
import {
  Botao,
  CampoForm,
  type CardKanbanDnd,
  type ColunaKanbanDnd,
  ConfirmacaoDialog,
  Drawer,
  EstadoTela,
  FaixaPendencia,
  KanbanDnd,
  useToast,
} from "../design/index.js";
import { PlacasPage } from "../placas/PlacasPage.js";
import {
  abrirCicloBimestralApi,
  atualizarDuracaoCicloApi,
  type CartaoBimestralDto,
  type ModeloMensagemDto,
  moverCartaoBimestralApi,
  obterModeloAtualizacaoApi,
  obterQuadroAtualizacaoApi,
  type QuadroAtualizacaoDto,
} from "./negociosApi.js";
import { ProprietarioNegociosPainel } from "./ProprietarioNegociosPainel.js";

const COLUNAS_META: Array<{ chave: ColunaAtualizacaoBimestral; titulo: string }> = [
  { chave: "atualizar", titulo: "Atualizar" },
  { chave: "contatado", titulo: "Contatado" },
  { chave: "atualizado", titulo: "Atualizado" },
  { chave: "retirado", titulo: "Retirado" },
];

type FiltroSituacao = "todos" | "com_telefone" | "sem_telefone" | "com_inativos" | "pendentes";

interface CardBimestralDnd extends CardKanbanDnd {
  cartao: CartaoBimestralDto;
}

export function NegociosPage({ sessao }: { sessao: RespostaSessao }) {
  const { notificar } = useToast();
  const podeEscrever = temPermissaoSessao(sessao, "negocios", "escrever");
  const podeGerenciar = temPermissaoSessao(sessao, "negocios", "gerenciar");
  const podeVerPlacas = temPermissaoSessao(sessao, "placas", "ler");

  const [aba, setAba] = useState<"bimestral" | "placas">("bimestral");
  const [quadro, setQuadro] = useState<QuadroAtualizacaoDto | null>(null);
  const [modelo, setModelo] = useState<ModeloMensagemDto | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [avisoConflito, setAvisoConflito] = useState<string | null>(null);

  const [filtroBusca, setFiltroBusca] = useState("");
  const [filtroColuna, setFiltroColuna] = useState<"" | ColunaAtualizacaoBimestral>("");
  const [filtroSituacao, setFiltroSituacao] = useState<FiltroSituacao>("todos");
  const [duracaoInput, setDuracaoInput] = useState("60");

  const [proprietarioSelecionadoId, setProprietarioSelecionadoId] = useState<number | null>(null);
  const [cartaoConfirmarRetirada, setCartaoConfirmarRetirada] = useState<CartaoBimestralDto | null>(
    null,
  );
  const [confirmarNovoCiclo, setConfirmarNovoCiclo] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [q, m] = await Promise.all([
        obterQuadroAtualizacaoApi(),
        obterModeloAtualizacaoApi().catch(() => null),
      ]);
      setQuadro(q);
      setModelo(m);
      if (q.ciclo) {
        setDuracaoInput(String(q.ciclo.duracao_dias));
      }
    } catch (causa) {
      setErro(
        causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar painel de Negócios.",
      );
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function executarMovimento(
    cartao: CartaoBimestralDto,
    destino: ColunaAtualizacaoBimestral,
    confirmado = false,
  ) {
    setAvisoConflito(null);
    try {
      const res = await moverCartaoBimestralApi(cartao.id, {
        coluna: destino,
        versao: cartao.versao,
        ...(confirmado ? { confirmado: true } : {}),
      });
      notificar(
        "sucesso",
        destino === "retirado" && res.imoveis_inativados
          ? `${cartao.proprietario_nome} movido para Retirado (${res.imoveis_inativados} imóvel(is) inativado(s)).`
          : `${cartao.proprietario_nome} movido para ${destino}.`,
      );
      await carregar();
    } catch (causa) {
      if (causa instanceof ErroApiCliente && causa.status === 409) {
        setAvisoConflito(causa.message);
        notificar("erro", causa.message);
        await carregar();
      } else {
        const msg =
          causa instanceof ErroApiCliente ? causa.message : "Erro ao mover cartão do proprietário.";
        setAvisoConflito(msg);
        notificar("erro", msg);
      }
    }
  }

  function aoMoverCard(cardId: string | number, paraColuna: string) {
    if (!quadro) {
      return;
    }
    const todos = [
      ...quadro.colunas.atualizar,
      ...quadro.colunas.contatado,
      ...quadro.colunas.atualizado,
      ...quadro.colunas.retirado,
    ];
    const cartao = todos.find((c) => String(c.id) === String(cardId));
    if (!cartao || cartao.coluna === paraColuna) {
      return;
    }
    const destino = paraColuna as ColunaAtualizacaoBimestral;
    if (destino === "retirado") {
      setCartaoConfirmarRetirada(cartao);
      return;
    }
    void executarMovimento(cartao, destino);
  }

  async function abrirNovoCiclo() {
    const dias = Number.parseInt(duracaoInput, 10);
    try {
      await abrirCicloBimestralApi(Number.isInteger(dias) && dias > 0 ? dias : undefined);
      setConfirmarNovoCiclo(false);
      notificar("sucesso", "Novo ciclo bimestral aberto.");
      await carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao abrir ciclo.");
    }
  }

  async function salvarDuracaoCiclo() {
    const dias = Number.parseInt(duracaoInput, 10);
    if (!Number.isInteger(dias) || dias < 1 || dias > 365) {
      notificar("erro", "Informe uma duração entre 1 e 365 dias.");
      return;
    }
    try {
      await atualizarDuracaoCicloApi(dias);
      notificar("sucesso", `Duração do ciclo ajustada para ${dias} dia(s).`);
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao atualizar duração.",
      );
    }
  }

  if (carregando && !quadro) {
    return <EstadoTela estado="carregando" titulo="Carregando módulo Negócios..." />;
  }
  if (erro || !quadro) {
    return (
      <EstadoTela
        estado="erro"
        mensagem={erro ?? "Painel de Negócios indisponível."}
        onTentarNovamente={() => void carregar()}
      />
    );
  }

  const todosCartoes = [
    ...quadro.colunas.atualizar,
    ...quadro.colunas.contatado,
    ...quadro.colunas.atualizado,
    ...quadro.colunas.retirado,
  ];
  const proprietarioDrawer =
    proprietarioSelecionadoId !== null
      ? (todosCartoes.find((c) => c.proprietario_pessoa_id === proprietarioSelecionadoId) ?? null)
      : null;

  const buscaLower = filtroBusca.trim().toLowerCase();
  const filtrarCartoes = (lista: CartaoBimestralDto[]): CartaoBimestralDto[] =>
    lista.filter((c) => {
      if (
        buscaLower &&
        !c.proprietario_nome.toLowerCase().includes(buscaLower) &&
        !c.proprietario_codigo.toLowerCase().includes(buscaLower)
      ) {
        return false;
      }
      if (filtroSituacao === "com_telefone" && !c.proprietario_telefone) {
        return false;
      }
      if (filtroSituacao === "sem_telefone" && c.proprietario_telefone) {
        return false;
      }
      if (filtroSituacao === "com_inativos" && c.imoveis_inativos.length === 0) {
        return false;
      }
      if (filtroSituacao === "pendentes" && c.coluna !== "atualizar" && c.coluna !== "contatado") {
        return false;
      }
      return true;
    });

  const colunasDnd: ColunaKanbanDnd<CardBimestralDnd>[] = COLUNAS_META.filter(
    (col) => !filtroColuna || col.chave === filtroColuna,
  ).map((col) => {
    const lista = filtrarCartoes(quadro.colunas[col.chave]);
    return {
      chave: col.chave,
      titulo: `${col.titulo} (${quadro.contadores[col.chave]})`,
      cards: lista.map((c) => ({
        id: c.id,
        titulo: c.proprietario_nome,
        subtitulo: `${c.proprietario_codigo} | ${c.total_imoveis_ativos} ativo(s)${
          c.imoveis_inativos.length > 0 ? ` | ${c.imoveis_inativos.length} inativo(s)` : ""
        }`,
        rotulo: !c.proprietario_telefone
          ? { texto: "Sem telefone", tom: "aviso" as const }
          : c.imoveis_inativos.length > 0
            ? { texto: `${c.imoveis_inativos.length} inativo(s)`, tom: "info" as const }
            : { texto: c.proprietario_telefone, tom: "neutro" as const },
        somenteLeitura: !podeEscrever,
        cartao: c,
      })),
    };
  });

  const pctStr = formatarPontosBase(quadro.progresso.percentual_pb);

  return (
    <section
      aria-labelledby="titulo-negocios"
      style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}
    >
      <header className="lista-cabecalho">
        <div>
          <h1 id="titulo-negocios" className="titulo-pagina" style={{ margin: 0 }}>
            Negócios
          </h1>
          <p className="texto-apoio">
            Atualização bimestral do acervo de proprietários e quadro de placas da imobiliária.
          </p>
        </div>
        <div className="lista-acoes">
          <Botao
            variante="secundario"
            icone={<RefreshCw size={15} aria-hidden="true" />}
            onClick={() => void carregar()}
          >
            Atualizar
          </Botao>
        </div>
      </header>

      <div className="tabs" role="tablist" aria-label="Seções de Negócios">
        <button
          type="button"
          role="tab"
          aria-selected={aba === "bimestral"}
          className={aba === "bimestral" ? "tab-btn tab-btn-ativa" : "tab-btn"}
          onClick={() => setAba("bimestral")}
        >
          Atualização bimestral
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={aba === "placas"}
          className={aba === "placas" ? "tab-btn tab-btn-ativa" : "tab-btn"}
          onClick={() => setAba("placas")}
        >
          Quadro de placas
        </button>
      </div>

      {aba === "placas" ? (
        podeVerPlacas ? (
          <PlacasPage sessao={sessao} ocultaCabecalho />
        ) : (
          <EstadoTela
            estado="sem_permissao"
            explicacao="Seu perfil não possui permissão de leitura no módulo Placas."
          />
        )
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
          {avisoConflito ? <FaixaPendencia mensagem={avisoConflito} /> : null}

          <div
            className="cartao"
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 16,
              flexWrap: "wrap",
            }}
          >
            {quadro.ciclo ? (
              <div style={{ display: "grid", gap: 6, flex: 1, minWidth: 280 }}>
                <div style={{ fontSize: 13 }}>
                  <strong>Ciclo #{quadro.ciclo.id}:</strong> início{" "}
                  {formatarDataPtBr(quadro.ciclo.inicio)} | término previsto{" "}
                  {formatarDataPtBr(quadro.ciclo.fim_previsto)} |{" "}
                  {quadro.ciclo.vencido
                    ? "Ciclo vencido"
                    : `${quadro.ciclo.dias_restantes} dia(s) restante(s)`}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <progress
                    max={Math.max(quadro.progresso.total, 1)}
                    value={quadro.progresso.concluidos}
                    aria-label="Progresso de atualização bimestral"
                    style={{ flex: 1, maxWidth: 320, height: 10 }}
                  />
                  <span style={{ fontSize: 13, fontWeight: 600 }}>
                    {quadro.progresso.concluidos} de {quadro.progresso.total} atualizados ({pctStr})
                  </span>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 13 }}>
                Nenhum ciclo bimestral aberto no momento.{" "}
                {podeGerenciar ? "Abra um ciclo para iniciar o acompanhamento." : null}
              </div>
            )}

            {podeGerenciar ? (
              <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
                <CampoForm
                  rotulo="Duração (dias)"
                  renderControle={({ id }) => (
                    <input
                      id={id}
                      type="number"
                      min={1}
                      max={365}
                      style={{ width: 88 }}
                      value={duracaoInput}
                      onChange={(e) => setDuracaoInput(e.target.value)}
                    />
                  )}
                />
                {quadro.ciclo ? (
                  <Botao
                    tamanho="sm"
                    variante="secundario"
                    onClick={() => void salvarDuracaoCiclo()}
                  >
                    Salvar duração
                  </Botao>
                ) : null}
                <Botao
                  tamanho="sm"
                  variante="primario"
                  onClick={() =>
                    quadro.ciclo ? setConfirmarNovoCiclo(true) : void abrirNovoCiclo()
                  }
                >
                  {quadro.ciclo ? "Encerrar e abrir novo ciclo" : "Abrir ciclo bimestral"}
                </Botao>
              </div>
            ) : null}
          </div>

          <div
            className="cartao"
            style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}
          >
            <CampoForm
              rotulo="Buscar proprietário"
              renderControle={({ id }) => (
                <input
                  id={id}
                  type="search"
                  placeholder="Nome ou código"
                  value={filtroBusca}
                  onChange={(e) => setFiltroBusca(e.target.value)}
                />
              )}
            />
            <CampoForm
              rotulo="Coluna"
              renderControle={({ id }) => (
                <select
                  id={id}
                  value={filtroColuna}
                  onChange={(e) =>
                    setFiltroColuna(e.target.value as "" | ColunaAtualizacaoBimestral)
                  }
                >
                  <option value="">Todas</option>
                  {COLUNAS_META.map((c) => (
                    <option key={c.chave} value={c.chave}>
                      {c.titulo}
                    </option>
                  ))}
                </select>
              )}
            />
            <CampoForm
              rotulo="Situação"
              renderControle={({ id }) => (
                <select
                  id={id}
                  value={filtroSituacao}
                  onChange={(e) => setFiltroSituacao(e.target.value as FiltroSituacao)}
                >
                  <option value="todos">Todos</option>
                  <option value="pendentes">Pendentes</option>
                  <option value="com_telefone">Com telefone</option>
                  <option value="sem_telefone">Sem telefone</option>
                  <option value="com_inativos">Com imóveis inativos</option>
                </select>
              )}
            />
          </div>

          {quadro.ciclo ? (
            <KanbanDnd
              ariaLabel="Quadro de atualização bimestral"
              colunas={colunasDnd}
              onMover={aoMoverCard}
              obterAcoesCard={(card) => (
                <>
                  <Botao
                    tamanho="sm"
                    variante="secundario"
                    icone={<UserCheck size={13} aria-hidden="true" />}
                    aria-label={`Proprietário ${card.cartao.proprietario_nome}`}
                    onClick={() => setProprietarioSelecionadoId(card.cartao.proprietario_pessoa_id)}
                  >
                    Proprietário
                  </Botao>
                  <Link
                    to={`/negocios/proprietarios/${card.cartao.proprietario_pessoa_id}`}
                    className="btn btn-fantasma btn-sm"
                  >
                    Página
                  </Link>
                </>
              )}
            />
          ) : (
            <EstadoTela
              estado="vazio"
              titulo="Sem ciclo bimestral ativo"
              descricao="Quando um ciclo estiver aberto, os proprietários aparecerão nas 4 colunas."
            />
          )}
        </div>
      )}

      <Drawer
        aberto={proprietarioDrawer !== null}
        titulo={
          proprietarioDrawer
            ? `Proprietário — ${proprietarioDrawer.proprietario_nome}`
            : "Proprietário"
        }
        onFechar={() => setProprietarioSelecionadoId(null)}
      >
        {proprietarioDrawer ? (
          <ProprietarioNegociosPainel
            cartao={proprietarioDrawer}
            modeloInicial={modelo}
            podeEscrever={podeEscrever}
            podeGerenciar={podeGerenciar}
            aoAtualizar={carregar}
          />
        ) : null}
      </Drawer>

      <ConfirmacaoDialog
        aberto={cartaoConfirmarRetirada !== null}
        titulo="Confirmar retirada do proprietário"
        mensagem={
          cartaoConfirmarRetirada
            ? `Ao mover ${cartaoConfirmarRetirada.proprietario_nome} para Retirado, os imóveis ativos deste proprietário serão inativados:`
            : ""
        }
        dependencias={
          cartaoConfirmarRetirada
            ? [
                `${cartaoConfirmarRetirada.total_imoveis_ativos} imóvel(is) ativo(s) serão inativados`,
                "A movimentação será bloqueada se existir contrato ativo ou em renovação.",
              ]
            : []
        }
        textoConfirmar="Confirmar retirada"
        destrutiva
        onCancelar={() => setCartaoConfirmarRetirada(null)}
        onConfirmar={() => {
          const alvo = cartaoConfirmarRetirada;
          setCartaoConfirmarRetirada(null);
          if (alvo) {
            void executarMovimento(alvo, "retirado", true);
          }
        }}
      />

      <ConfirmacaoDialog
        aberto={confirmarNovoCiclo}
        titulo="Abrir novo ciclo bimestral"
        mensagem="Esta ação encerrará o ciclo atual e criará um novo ciclo aberto com todos os proprietários elegíveis."
        textoConfirmar="Abrir novo ciclo"
        onCancelar={() => setConfirmarNovoCiclo(false)}
        onConfirmar={() => void abrirNovoCiclo()}
      />
    </section>
  );
}
