import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { ErroApiCliente, type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";
import {
  Botao,
  EstadoTela,
  PaginaLista,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../design/index.js";
import {
  concluirImovelApi,
  concluirPessoaApi,
  type ItemFilaPendenteDto,
  listarCadastrosPendentesApi,
} from "./cadastrosApi.js";

export function PendentesPage({ sessao }: { sessao: RespostaSessao }) {
  const { notificar } = useToast();
  const podeEscrever = temPermissaoSessao(sessao, "cadastros", "escrever");
  const [itens, setItens] = useState<ItemFilaPendenteDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      setItens(await listarCadastrosPendentesApi());
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar pendentes.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function concluir(item: ItemFilaPendenteDto): Promise<void> {
    try {
      if (item.entidade === "pessoa") {
        await concluirPessoaApi(item.id, item.versao);
      } else {
        await concluirImovelApi(item.id, item.versao);
      }
      setItens((prev) => prev.filter((x) => !(x.entidade === item.entidade && x.id === item.id)));
      notificar("sucesso", `${item.codigo} concluído.`);
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente
          ? causa.message
          : "Complete os dados obrigatórios na ficha primeiro.",
      );
    }
  }

  return (
    <PaginaLista
      titulo="Cadastros pendentes"
      subtitulo="Registros salvos de forma rápida que aguardam revisão ou complementação."
    >
      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando fila de pendentes..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : itens.length === 0 ? (
        <EstadoTela estado="vazio" titulo="Nenhum cadastro pendente" />
      ) : (
        <TabelaDados
          legenda="Fila de cadastros pendentes"
          linhas={itens}
          obterId={(i) => `${i.entidade}-${i.id}`}
          colunas={[
            {
              chave: "entidade",
              titulo: "Tipo",
              renderizar: (i) => <SeloStatus tom="aviso" texto={i.entidade} />,
            },
            {
              chave: "codigo",
              titulo: "Código",
              renderizar: (i) => (
                <Link to={i.rota} style={{ color: "var(--primary)", fontWeight: 600 }}>
                  {i.codigo}
                </Link>
              ),
            },
            { chave: "titulo", titulo: "Cadastro", renderizar: (i) => i.titulo },
            {
              chave: "pendencias",
              titulo: "Pendências",
              renderizar: (i) => i.pendencias.join("; "),
            },
            {
              chave: "acoes",
              titulo: "Ações",
              renderizar: (i) => (
                <div className="lista-acoes">
                  <Link className="btn btn-sm" to={i.rota} style={{ textDecoration: "none" }}>
                    Revisar ficha
                  </Link>
                  {podeEscrever ? (
                    <Botao tamanho="sm" variante="primario" onClick={() => void concluir(i)}>
                      Concluir
                    </Botao>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      )}
    </PaginaLista>
  );
}
