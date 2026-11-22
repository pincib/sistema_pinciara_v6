import { PAPEIS_PESSOA, type PapelPessoa, TIPOS_PESSOA, type TipoPessoa } from "@pinciara/shared";
import { Download, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ErroApiCliente, type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";
import {
  Botao,
  EstadoTela,
  PaginaLista,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../design/index.js";
import { exportarListagemArquivo, listarPessoasApi, type PessoaDto } from "./cadastrosApi.js";

export function PessoasListPage({ sessao }: { sessao: RespostaSessao }) {
  const navigate = useNavigate();
  const { notificar } = useToast();
  const podeEscrever = temPermissaoSessao(sessao, "cadastros", "escrever");

  const [busca, setBusca] = useState("");
  const [tipoPessoa, setTipoPessoa] = useState<TipoPessoa | "">("");
  const [papel, setPapel] = useState<PapelPessoa | "">("");
  const [apenasPendentes, setApenasPendentes] = useState(false);

  const [itens, setItens] = useState<PessoaDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const res = await listarPessoasApi({
        q: busca.trim() || undefined,
        tipo_pessoa: tipoPessoa || undefined,
        papel: papel || undefined,
        pendente: apenasPendentes ? true : undefined,
        limite: 50,
      });
      setItens(res.dados ?? []);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar pessoas.");
    } finally {
      setCarregando(false);
    }
  }, [apenasPendentes, busca, papel, tipoPessoa]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function exportar(formato: "csv" | "xlsx" | "pdf"): Promise<void> {
    try {
      await exportarListagemArquivo("pessoas", formato, busca, apenasPendentes ? true : undefined);
    } catch (causa) {
      notificar("erro", causa instanceof Error ? causa.message : "Erro ao exportar.");
    }
  }

  return (
    <PaginaLista
      titulo="Pessoas"
      acoes={
        <>
          <Botao
            variante="secundario"
            icone={<Download size={15} aria-hidden="true" />}
            onClick={() => void exportar("csv")}
          >
            Exportar CSV
          </Botao>
          <Botao variante="secundario" onClick={() => void exportar("xlsx")}>
            Exportar XLSX
          </Botao>
          <Botao variante="secundario" onClick={() => void exportar("pdf")}>
            Exportar PDF
          </Botao>
          {podeEscrever ? (
            <Botao
              variante="primario"
              icone={<Plus size={15} aria-hidden="true" />}
              onClick={() => navigate("/cadastros/pessoas/nova")}
            >
              Nova pessoa
            </Botao>
          ) : null}
        </>
      }
      busca={{
        valor: busca,
        rotulo: "Buscar pessoa",
        placeholder: "Código, nome, documento ou e-mail...",
        onMudar: setBusca,
      }}
      filtrosExtras={
        <>
          <select
            aria-label="Filtrar por tipo de pessoa"
            className="campo-input"
            value={tipoPessoa}
            onChange={(e) => setTipoPessoa(e.target.value as TipoPessoa | "")}
          >
            <option value="">PF e PJ</option>
            {TIPOS_PESSOA.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por papel"
            className="campo-input"
            value={papel}
            onChange={(e) => setPapel(e.target.value as PapelPessoa | "")}
          >
            <option value="">Todos os papéis</option>
            {PAPEIS_PESSOA.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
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
    >
      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando pessoas..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : itens.length === 0 ? (
        <EstadoTela
          estado="vazio"
          titulo="Ainda não há pessoas cadastradas"
          descricao="Cadastre uma pessoa ou ajuste os filtros aplicados."
          acao={
            podeEscrever ? (
              <Botao variante="secundario" onClick={() => navigate("/cadastros/pessoas/nova")}>
                Cadastrar pessoa
              </Botao>
            ) : undefined
          }
        />
      ) : (
        <TabelaDados
          legenda="Listagem de pessoas"
          linhas={itens}
          obterId={(p) => p.id}
          colunas={[
            {
              chave: "codigo",
              titulo: "Código",
              renderizar: (p) => (
                <Link
                  to={`/cadastros/pessoas/${p.id}`}
                  style={{ color: "var(--primary)", fontWeight: 600 }}
                >
                  {p.codigo}
                </Link>
              ),
            },
            { chave: "nome", titulo: "Nome", renderizar: (p) => p.nome },
            { chave: "tipo", titulo: "Tipo", renderizar: (p) => p.tipo_pessoa },
            {
              chave: "documento",
              titulo: "CPF/CNPJ",
              numerica: true,
              renderizar: (p) => p.cpf_cnpj ?? "-",
            },
            {
              chave: "papeis",
              titulo: "Papéis",
              renderizar: (p) => p.papeis.join(", "),
            },
            {
              chave: "pendente",
              titulo: "Situação",
              renderizar: (p) =>
                p.pendente ? (
                  <SeloStatus tom="aviso" texto="Pendente" />
                ) : (
                  <SeloStatus tom="ok" texto="Completo" />
                ),
            },
          ]}
        />
      )}
    </PaginaLista>
  );
}
