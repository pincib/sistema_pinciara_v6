import { formatarReais } from "@pinciara/shared";
import { Bell, FilePlus2, PanelRightOpen, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  Arvore,
  Botao,
  CampoForm,
  type CardKanbanBase,
  CartaoKpi,
  type ColunaKanbanBase,
  type ColunaTabela,
  ConfirmacaoDialog,
  Drawer,
  EstadoTela,
  FaixaDesligado,
  FormGrade,
  FormSecao,
  GraficoArea,
  GraficoFunil,
  GraficoHeatmap,
  GraficoPizza,
  KanbanBase,
  type NoArvore,
  PaginaLista,
  SeloStatus,
  TabelaDados,
  useToast,
} from "./index.js";

interface LinhaExemplo {
  id: string;
  codigo: string;
  imovel: string;
  aluguelCentavos: bigint;
  status: "ok" | "aviso" | "erro";
  statusTexto: string;
}

const LINHAS_INICIAIS: LinhaExemplo[] = [
  {
    id: "CT0001",
    codigo: "CT0001",
    imovel: "Rua Icaraí, 120",
    aluguelCentavos: 320000n,
    status: "ok",
    statusTexto: "Em dia",
  },
  {
    id: "CT0002",
    codigo: "CT0002",
    imovel: "Av. Amaral Peixoto, 450",
    aluguelCentavos: 185000n,
    status: "aviso",
    statusTexto: "Pendente",
  },
  {
    id: "CT0003",
    codigo: "CT0003",
    imovel: "Rua Mariz e Barros, 88",
    aluguelCentavos: 240000n,
    status: "erro",
    statusTexto: "Em atraso",
  },
];

const ARVORE_INICIAL: NoArvore[] = [
  {
    id: "pasta-contratos",
    titulo: "Contratos ativos",
    filhos: [
      { id: "nota-vistoria", titulo: "Roteiro de vistoria" },
      { id: "nota-reajuste", titulo: "Checklist de reajuste" },
    ],
  },
  {
    id: "pasta-financeiro",
    titulo: "Rotinas financeiras",
    filhos: [{ id: "nota-fechamento", titulo: "Fechamento mensal" }],
  },
];

const KANBAN_INICIAL: ColunaKanbanBase<CardKanbanBase>[] = [
  {
    chave: "a_fazer",
    titulo: "A fazer",
    cards: [
      {
        id: 1,
        titulo: "Revisar contrato CT0001",
        responsavel: "Ana Paula",
        prazo: "25/11/2026",
        rotulo: { texto: "Prioridade", tom: "aviso" },
      },
    ],
  },
  {
    chave: "em_andamento",
    titulo: "Em andamento",
    cards: [
      {
        id: 2,
        titulo: "Emitir carta de reajuste",
        responsavel: "Marcos Vinícius",
        prazo: "28/11/2026",
        rotulo: { texto: "No prazo", tom: "info" },
      },
    ],
  },
  {
    chave: "concluido",
    titulo: "Concluído",
    cards: [],
  },
];

const ESCALA_AZUL = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];
const TOKENS_SEMANTICOS = [
  "primary",
  "ok",
  "warn",
  "danger",
  "info",
  "surface",
  "surface-2",
  "border",
];

export function VitrineDesignPage() {
  const { notificar } = useToast();
  const [busca, setBusca] = useState("");
  const [selecionados, setSelecionados] = useState<(string | number)[]>([]);
  const [drawerAberto, setDrawerAberto] = useState(false);
  const [confirmacaoAberta, setConfirmacaoAberta] = useState(false);
  const [noSelecionado, setNoSelecionado] = useState<string | null>(null);
  const [colunasKanban, setColunasKanban] = useState(KANBAN_INICIAL);
  const [nomeCampo, setNomeCampo] = useState("Apartamento Icaraí");
  const [valorCampo, setValorCampo] = useState("");
  const [erroValor, setErroValor] = useState<string | undefined>(undefined);

  const linhasFiltradas = LINHAS_INICIAIS.filter(
    (l) =>
      !busca ||
      l.codigo.toLowerCase().includes(busca.toLowerCase()) ||
      l.imovel.toLowerCase().includes(busca.toLowerCase()),
  );

  const totalCentavos = linhasFiltradas.reduce((acc, l) => acc + l.aluguelCentavos, 0n);

  const colunasTabela: ColunaTabela<LinhaExemplo>[] = [
    {
      chave: "codigo",
      titulo: "Código",
      renderizar: (l) => <strong>{l.codigo}</strong>,
      rodape: "Total",
    },
    {
      chave: "imovel",
      titulo: "Imóvel",
      renderizar: (l) => l.imovel,
    },
    {
      chave: "aluguel",
      titulo: "Aluguel mensal",
      numerica: true,
      renderizar: (l) => formatarReais(l.aluguelCentavos),
      rodape: formatarReais(totalCentavos),
    },
    {
      chave: "status",
      titulo: "Status",
      renderizar: (l) => <SeloStatus tom={l.status} texto={l.statusTexto} />,
    },
  ];

  const moverCardKanban = (cardId: string | number, paraColuna: string) => {
    setColunasKanban((atual) => {
      const card = atual.flatMap((c) => c.cards).find((c) => c.id === cardId);
      if (!card) {
        return atual;
      }
      return atual.map((col) => {
        const semCard = col.cards.filter((c) => c.id !== cardId);
        if (col.chave === paraColuna) {
          return { ...col, cards: [...semCard, card] };
        }
        return { ...col, cards: semCard };
      });
    });
    notificar("info", `Cartão #${String(cardId)} movido para ${paraColuna}.`);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
      <PaginaLista
        titulo="Sistema de Design"
        subtitulo="Componentes da Plataforma Pinciara nos temas claro e escuro."
        pendencia={{
          mensagem: "Hoje: 2 leads aguardando 1º contato dentro do SLA de 1 hora.",
        }}
        kpis={
          <div className="kpi-grade">
            <CartaoKpi
              titulo="Taxa de ocupação"
              valor="92,5%"
              variacao={{ direcao: "alta", sentido: "ok", texto: "+4,2 pp vs mês anterior" }}
            />
            <CartaoKpi
              titulo="Inadimplência"
              valor="R$ 4.200,00"
              variacao={{ direcao: "baixa", sentido: "ok", texto: "-1,8% vs mês anterior" }}
            />
            <CartaoKpi
              titulo="Repasses previstos"
              valor={formatarReais(totalCentavos)}
              variacao={{ direcao: "estavel", sentido: "neutro", texto: "Estável no período" }}
            />
          </div>
        }
        busca={{
          valor: busca,
          rotulo: "Buscar contrato de exemplo",
          placeholder: "Filtrar por código ou imóvel...",
          onMudar: setBusca,
        }}
        filtroAtivoTexto={busca ? `Filtro: ${busca}` : "Exibindo todos os contratos"}
        acoes={
          <>
            <Botao
              variante="secundario"
              icone={<PanelRightOpen size={15} />}
              onClick={() => setDrawerAberto(true)}
            >
              Abrir drawer 440 px
            </Botao>
            <Botao
              variante="perigo"
              icone={<Trash2 size={15} />}
              onClick={() => setConfirmacaoAberta(true)}
            >
              Abrir confirmação destrutiva
            </Botao>
            <Botao
              variante="primario"
              icone={<Bell size={15} />}
              onClick={() => notificar("sucesso", "Alteração salva com sucesso.")}
            >
              Exibir toast de sucesso
            </Botao>
          </>
        }
        barraLote={{
          quantidade: selecionados.length,
          acoes: (
            <Botao variante="secundario" tamanho="sm" onClick={() => setSelecionados([])}>
              Limpar seleção
            </Botao>
          ),
        }}
      >
        <FaixaDesligado
          titulo="Integração WhatsApp API"
          motivo="Sem credencial configurada nesta versão."
        />

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
          <SeloStatus tom="ok" texto="Em dia" />
          <SeloStatus tom="aviso" texto="Pendente" />
          <SeloStatus tom="erro" texto="Em atraso" />
          <SeloStatus tom="info" texto="Simulado" />
          <SeloStatus tom="neutro" texto="Desligado" />
        </div>

        <TabelaDados
          legenda="Tabela de demonstração de contratos"
          linhas={linhasFiltradas}
          obterId={(l) => l.id}
          colunas={colunasTabela}
          selecionados={selecionados}
          onMudarSelecao={setSelecionados}
          mostrarRodape
        />
      </PaginaLista>

      <section className="cartao" aria-labelledby="sec-estados">
        <h2 id="sec-estados" className="form-secao-titulo">
          Estados obrigatórios de tela
        </h2>
        <div className="form-grade form-grade-2">
          <EstadoTela estado="carregando" titulo="Carregando dados da vitrine..." />
          <EstadoTela
            estado="vazio"
            descricao="Cadastre o primeiro registro para iniciar a visualização."
            acao={
              <Botao variante="primario" icone={<FilePlus2 size={14} />}>
                Criar registro
              </Botao>
            }
          />
          <EstadoTela
            estado="erro"
            mensagem="Não foi possível conectar ao serviço no momento."
            onTentarNovamente={() => notificar("info", "Nova tentativa solicitada.")}
          />
          <EstadoTela estado="sem_permissao" />
        </div>
      </section>

      <section className="cartao" aria-labelledby="sec-kanban">
        <h2 id="sec-kanban" className="form-secao-titulo">
          Quadro Kanban (arrastar e seletor por teclado)
        </h2>
        <KanbanBase colunas={colunasKanban} onMover={moverCardKanban} />
      </section>

      <section className="cartao" aria-labelledby="sec-arvore">
        <h2 id="sec-arvore" className="form-secao-titulo">
          Árvore hierárquica
        </h2>
        <Arvore
          titulo="Árvore de documentos de exemplo"
          itens={ARVORE_INICIAL}
          selecionadoId={noSelecionado}
          onSelecionar={setNoSelecionado}
        />
      </section>

      <section aria-labelledby="sec-form">
        <h2 id="sec-form" className="titulo-pagina">
          Formulário em grade com índice lateral
        </h2>
        <FormGrade
          ariaLabel="Formulário de demonstração"
          secoesIndice={[
            { id: "secao-dados-basicos", titulo: "Dados básicos" },
            { id: "secao-valores", titulo: "Valores" },
          ]}
          onSubmit={(e) => {
            e.preventDefault();
            if (!valorCampo.trim()) {
              setErroValor("Informe um valor em reais para continuar.");
              return;
            }
            setErroValor(undefined);
            notificar("sucesso", "Formulário validado.");
          }}
          onCancelar={() => setValorCampo("")}
        >
          <FormSecao id="secao-dados-basicos" titulo="Dados básicos" colunas={2}>
            <CampoForm
              rotulo="Identificação do imóvel"
              obrigatorio
              ajuda="Use nome amigável para busca rápida."
              renderControle={({ id, ariaDescribedBy, ariaInvalid, required }) => (
                <input
                  id={id}
                  type="text"
                  className="campo-input"
                  value={nomeCampo}
                  onChange={(e) => setNomeCampo(e.target.value)}
                  aria-describedby={ariaDescribedBy}
                  aria-invalid={ariaInvalid}
                  required={required}
                />
              )}
            />
            <CampoForm
              rotulo="Observações internas"
              linhaCheia
              renderControle={({ id, ariaDescribedBy, ariaInvalid, required }) => (
                <textarea
                  id={id}
                  className="campo-textarea"
                  rows={2}
                  aria-describedby={ariaDescribedBy}
                  aria-invalid={ariaInvalid}
                  required={required}
                />
              )}
            />
          </FormSecao>

          <FormSecao id="secao-valores" titulo="Valores" colunas={2}>
            <CampoForm
              rotulo="Valor de referência"
              obrigatorio
              erro={erroValor}
              renderControle={({ id, ariaDescribedBy, ariaInvalid, required }) => (
                <input
                  id={id}
                  type="text"
                  className="campo-input"
                  value={valorCampo}
                  onChange={(e) => {
                    setValorCampo(e.target.value);
                    if (erroValor) {
                      setErroValor(undefined);
                    }
                  }}
                  placeholder="Ex.: 2.500,00"
                  aria-describedby={ariaDescribedBy}
                  aria-invalid={ariaInvalid}
                  required={required}
                />
              )}
            />
          </FormSecao>
        </FormGrade>
      </section>

      <section className="cartao" style={{ marginTop: 16 }} aria-labelledby="sec-paleta">
        <h2 id="sec-paleta" className="form-secao-titulo">
          Paleta e tokens
        </h2>
        <div className="vitrine-paleta">
          {[...ESCALA_AZUL.map((n) => `blue-${n}`), ...TOKENS_SEMANTICOS].map((token) => (
            <div key={token} className="vitrine-amostra">
              <span className="vitrine-cor" style={{ backgroundColor: `var(--${token})` }} />
              <code>{token}</code>
            </div>
          ))}
        </div>
      </section>

      <section className="cartao" style={{ marginTop: 16 }} aria-label="Gráficos Bklit">
        <h2 className="titulo-pagina" style={{ marginTop: 0 }}>
          Gráficos (Area, Pie, Funil e Heatmap)
        </h2>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: 16,
          }}
        >
          <GraficoArea
            dados={[
              { mes: "Set", previsto: 42000, recebido: 39500 },
              { mes: "Out", previsto: 45000, recebido: 43200 },
              { mes: "Nov", previsto: 48000, recebido: 46100 },
            ]}
            chaveX="mes"
            series={[
              { chave: "previsto", rotulo: "Previsto", cor: "var(--s1)" },
              { chave: "recebido", rotulo: "Recebido", cor: "var(--ok)" },
            ]}
          />
          <GraficoPizza
            itens={[
              { rotulo: "Locados", valor: 64, cor: "var(--ok)" },
              { rotulo: "Disponíveis", valor: 22, cor: "var(--s1)" },
              { rotulo: "Pendentes", valor: 9, cor: "var(--warn)" },
            ]}
          />
          <GraficoFunil
            etapas={[
              { rotulo: "Leads novos", valor: 120 },
              { rotulo: "Qualificados", valor: 74 },
              { rotulo: "Visitas", valor: 38 },
              { rotulo: "Fechados", valor: 16, cor: "var(--ok)" },
            ]}
          />
          <GraficoHeatmap
            linhas={["Seg", "Ter", "Qua"]}
            colunas={["09h", "12h", "15h", "18h"]}
            celulas={[
              { linha: "Seg", coluna: "09h", valor: 4 },
              { linha: "Seg", coluna: "12h", valor: 2 },
              { linha: "Seg", coluna: "15h", valor: 7 },
              { linha: "Seg", coluna: "18h", valor: 3 },
              { linha: "Ter", coluna: "09h", valor: 6 },
              { linha: "Ter", coluna: "12h", valor: 5 },
              { linha: "Ter", coluna: "15h", valor: 9 },
              { linha: "Ter", coluna: "18h", valor: 4 },
              { linha: "Qua", coluna: "09h", valor: 3 },
              { linha: "Qua", coluna: "12h", valor: 8 },
              { linha: "Qua", coluna: "15h", valor: 6 },
              { linha: "Qua", coluna: "18h", valor: 2 },
            ]}
          />
        </div>
      </section>

      <Drawer
        aberto={drawerAberto}
        titulo="Detalhes rápidos (Drawer 440 px)"
        onFechar={() => setDrawerAberto(false)}
        rodape={
          <Botao variante="primario" onClick={() => setDrawerAberto(false)}>
            Concluir visualização
          </Botao>
        }
      >
        <p>Painel lateral de 440 px com foco contido e fechamento via Esc.</p>
      </Drawer>

      <ConfirmacaoDialog
        aberto={confirmacaoAberta}
        titulo="Confirmar exclusão para a lixeira"
        mensagem="Isto apaga Imóvel IM00042: vai para a lixeira."
        dependencias={["Contrato CT0001 (ativo)"]}
        textoConfirmar="Mover para a lixeira"
        destrutiva
        onCancelar={() => setConfirmacaoAberta(false)}
        onConfirmar={() => {
          setConfirmacaoAberta(false);
          notificar("info", "Confirmação executada na demonstração.");
        }}
      />
    </div>
  );
}
