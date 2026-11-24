import {
  PRETENSOES_IMOVEL,
  type PretensaoImovel,
  TIPOS_IMOVEL,
  type TipoImovel,
} from "@pinciara/shared";
import { Download, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ErroApiCliente, type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";
import {
  Botao,
  CartaoKpi,
  ConfirmacaoDialog,
  EstadoTela,
  PaginaLista,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../design/index.js";
import {
  apagarImovelApi,
  exportarListagemArquivo,
  type ImovelDto,
  listarImoveisApi,
} from "./cadastrosApi.js";

const ROTULOS_PRETENSAO: Record<string, string> = {
  locacao: "Locação",
  venda: "Venda",
  ambos: "Ambos",
};

export function rotuloPretensao(valor: string | null | undefined): string {
  if (!valor) {
    return "Não informado";
  }
  return ROTULOS_PRETENSAO[valor.toLowerCase()] ?? valor;
}

export function ImoveisListPage({ sessao }: { sessao: RespostaSessao }) {
  const navigate = useNavigate();
  const { notificar } = useToast();
  const podeEscrever = temPermissaoSessao(sessao, "cadastros", "escrever");
  const podeGerenciar = temPermissaoSessao(sessao, "cadastros", "gerenciar");

  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState<TipoImovel | "">("");
  const [pretensao, setPretensao] = useState<PretensaoImovel | "">("");
  const [locadoFiltro, setLocadoFiltro] = useState<"" | "true" | "false">("");
  const [apenasPendentes, setApenasPendentes] = useState(false);

  const [itens, setItens] = useState<ImovelDto[]>([]);
  const [resumo, setResumo] = useState({ total: 0, locados: 0, disponiveis: 0, pendentes: 0 });
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [selecionados, setSelecionados] = useState<Array<string | number>>([]);
  const [confirmarLote, setConfirmarLote] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const res = await listarImoveisApi({
        q: busca.trim() || undefined,
        tipo: tipo || undefined,
        pretensao: pretensao || undefined,
        locado: locadoFiltro === "" ? undefined : locadoFiltro === "true",
        pendente: apenasPendentes ? true : undefined,
        limite: 50,
      });
      setItens(res.dados ?? []);
      const loc = res.resumo?.locados ?? (res.dados ?? []).filter((i) => i.locado).length;
      const pend = res.resumo?.pendentes ?? (res.dados ?? []).filter((i) => i.pendente).length;
      const tot = res.resumo?.total ?? res.total ?? (res.dados ?? []).length;
      setResumo({
        total: tot,
        locados: loc,
        disponiveis: res.resumo?.disponiveis ?? Math.max(0, tot - loc),
        pendentes: pend,
      });
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar imóveis.");
    } finally {
      setCarregando(false);
    }
  }, [apenasPendentes, busca, locadoFiltro, pretensao, tipo]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function exportar(formato: "csv" | "xlsx" | "pdf"): Promise<void> {
    try {
      await exportarListagemArquivo("imoveis", formato, busca, apenasPendentes ? true : undefined);
    } catch (causa) {
      notificar("erro", causa instanceof Error ? causa.message : "Erro ao exportar.");
    }
  }

  async function executarExclusaoLote(): Promise<void> {
    try {
      for (const idRaw of selecionados) {
        await apagarImovelApi(Number.parseInt(String(idRaw), 10));
      }
      setSelecionados([]);
      setConfirmarLote(false);
      notificar("sucesso", "Imóveis movidos para a lixeira.");
      void carregar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Falha na ação em lote.");
      setConfirmarLote(false);
    }
  }

  const filtrosAtivos = [
    tipo ? `Tipo: ${tipo}` : "",
    pretensao ? `Pretensão: ${pretensao}` : "",
    locadoFiltro ? (locadoFiltro === "true" ? "Locados" : "Disponíveis") : "",
    apenasPendentes ? "Pendentes" : "",
  ]
    .filter(Boolean)
    .join(" | ");

  return (
    <PaginaLista
      titulo="Imóveis"
      acoes={
        <>
          <div className="btn-grupo">
            <Botao
              variante="secundario"
              icone={<Download size={15} aria-hidden="true" />}
              onClick={() => void exportar("csv")}
            >
              CSV
            </Botao>
            <Botao variante="secundario" onClick={() => void exportar("xlsx")}>
              XLSX
            </Botao>
            <Botao variante="secundario" onClick={() => void exportar("pdf")}>
              PDF
            </Botao>
          </div>
          {podeEscrever ? (
            <Botao
              variante="primario"
              icone={<Plus size={15} aria-hidden="true" />}
              onClick={() => navigate("/cadastros/imoveis/novo")}
            >
              Novo imóvel
            </Botao>
          ) : null}
        </>
      }
      kpis={
        <div className="kpi-grade">
          <CartaoKpi titulo="Total de imóveis" valor={String(resumo.total)} />
          <CartaoKpi titulo="Locados" valor={String(resumo.locados)} />
          <CartaoKpi titulo="Disponíveis" valor={String(resumo.disponiveis)} />
          <CartaoKpi titulo="Pendentes" valor={String(resumo.pendentes)} />
        </div>
      }
      busca={{
        valor: busca,
        rotulo: "Buscar imóvel",
        placeholder: "Buscar código ou endereço",
        onMudar: setBusca,
      }}
      {...(filtrosAtivos ? { filtroAtivoTexto: filtrosAtivos } : {})}
      filtrosExtras={
        <>
          <select
            aria-label="Filtrar por tipo de imóvel"
            className="campo-select"
            value={tipo}
            onChange={(e) => setTipo(e.target.value as TipoImovel | "")}
          >
            <option value="">Todos os tipos</option>
            {TIPOS_IMOVEL.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por pretensão"
            className="campo-select"
            value={pretensao}
            onChange={(e) => setPretensao(e.target.value as PretensaoImovel | "")}
          >
            <option value="">Todas as pretensões</option>
            {PRETENSOES_IMOVEL.map((p) => (
              <option key={p} value={p}>
                {rotuloPretensao(p)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por ocupação"
            className="campo-select"
            value={locadoFiltro}
            onChange={(e) => setLocadoFiltro(e.target.value as "" | "true" | "false")}
          >
            <option value="">Locado e disponível</option>
            <option value="true">Somente locados</option>
            <option value="false">Somente disponíveis</option>
          </select>

          <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <input
              type="checkbox"
              checked={apenasPendentes}
              onChange={(e) => setApenasPendentes(e.target.checked)}
            />
            <span>Apenas pendentes</span>
          </label>
        </>
      }
      {...(podeGerenciar && selecionados.length > 0
        ? {
            barraLote: {
              quantidade: selecionados.length,
              acoes: (
                <Botao
                  variante="perigo"
                  tamanho="sm"
                  icone={<Trash2 size={14} aria-hidden="true" />}
                  onClick={() => setConfirmarLote(true)}
                >
                  Mover para lixeira
                </Botao>
              ),
            },
          }
        : {})}
    >
      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando imóveis..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : itens.length === 0 ? (
        <EstadoTela
          estado="vazio"
          titulo="Ainda não há imóveis cadastrados"
          descricao="Cadastre um imóvel ou ajuste os filtros da listagem."
          acao={
            podeEscrever ? (
              <Botao variante="secundario" onClick={() => navigate("/cadastros/imoveis/novo")}>
                Cadastrar imóvel
              </Botao>
            ) : undefined
          }
        />
      ) : (
        <TabelaDados
          legenda="Listagem de imóveis"
          linhas={itens}
          obterId={(i) => i.id}
          {...(podeGerenciar ? { selecionados, onMudarSelecao: setSelecionados } : {})}
          colunas={[
            {
              chave: "codigo",
              titulo: "Código",
              renderizar: (i) => (
                <Link to={`/cadastros/imoveis/${i.id}`} className="link-inline">
                  {i.codigo}
                </Link>
              ),
            },
            { chave: "tipo", titulo: "Tipo", renderizar: (i) => i.tipo_imovel },
            {
              chave: "endereco",
              titulo: "Endereço",
              renderizar: (i) =>
                `${i.logradouro}, ${i.numero}${i.bairro ? ` - ${i.bairro}` : ""}, ${i.cidade}`,
            },
            {
              chave: "pretensao",
              titulo: "Pretensão",
              renderizar: (i) => <SeloStatus tom="neutro" texto={rotuloPretensao(i.pretensao)} />,
            },
            {
              chave: "situacao",
              titulo: "Situação",
              renderizar: (i) => (
                <div style={{ display: "flex", gap: 6 }}>
                  <SeloStatus
                    tom={i.locado ? "info" : "ok"}
                    texto={i.locado ? "Locado" : "Disponível"}
                  />
                  {i.pendente ? <SeloStatus tom="aviso" texto="Pendente" /> : null}
                </div>
              ),
            },
          ]}
        />
      )}

      <ConfirmacaoDialog
        aberto={confirmarLote}
        titulo="Mover imóveis para lixeira"
        mensagem={`Enviar ${selecionados.length} imóvel(eis) selecionado(s) para a lixeira?`}
        destrutiva
        onConfirmar={() => void executarExclusaoLote()}
        onCancelar={() => setConfirmarLote(false)}
      />
    </PaginaLista>
  );
}
