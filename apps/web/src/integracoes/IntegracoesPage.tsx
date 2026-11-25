import { perfilTemAcessoTotal } from "@pinciara/shared";
import { useCallback, useEffect, useState } from "react";
import { ErroApiCliente, type RespostaSessao, requisitarApi } from "../api/cliente.js";
import { Botao, EstadoTela, FaixaDesligado, useToast } from "../design/index.js";

export interface IntegracaoStatusDto {
  nome: string;
  titulo: string;
  status: "Desligado";
  afirmaEnvio: false;
  motivo: string;
}

export function IntegracoesPainel() {
  const { notificar } = useToast();
  const [itens, setItens] = useState<IntegracaoStatusDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [ultimoTeste, setUltimoTeste] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const res = await requisitarApi<{ dados: IntegracaoStatusDto[] }>("/integracoes");
      setItens(res.dados);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar integrações.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function verificarStatus(nome: string) {
    try {
      await requisitarApi(`/integracoes/${encodeURIComponent(nome)}/teste`, {
        metodo: "POST",
        corpo: {},
      });
    } catch (causa) {
      const msg =
        causa instanceof ErroApiCliente
          ? causa.message
          : "Integração permanece desligada nesta versão.";
      setUltimoTeste(msg);
      notificar("info", msg);
    }
  }

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Carregando integrações..." />;
  }
  if (erro) {
    return <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />;
  }

  if (itens.length === 0) {
    return (
      <EstadoTela
        estado="vazio"
        titulo="Nenhuma integração configurada"
        descricao="As integrações externas aparecem aqui conforme forem registradas."
      />
    );
  }

  return (
    <div className="pilha-md">
      {ultimoTeste ? (
        <div role="status" className="cartao" style={{ padding: 10, fontSize: 13 }}>
          {ultimoTeste}
        </div>
      ) : null}

      {itens.map((item) => (
        <FaixaDesligado
          key={item.nome}
          titulo={item.titulo}
          motivo={item.motivo}
          acao={
            <Botao
              variante="secundario"
              tamanho="sm"
              onClick={() => void verificarStatus(item.nome)}
            >
              Verificar status
            </Botao>
          }
        />
      ))}
    </div>
  );
}

export function IntegracoesPage({ sessao }: { sessao: RespostaSessao }) {
  if (!perfilTemAcessoTotal(sessao.usuario.perfil, "integracoes")) {
    return (
      <EstadoTela
        estado="sem_permissao"
        titulo="Permissão insuficiente"
        explicacao="Seu perfil não pode consultar o estado das integrações externas."
      />
    );
  }

  return (
    <div className="pagina-stack">
      <header className="lista-cabecalho">
        <div>
          <h1 className="titulo-pagina">Integrações externas</h1>
          <p className="texto-apoio">
            Conectores externos permanecem desligados até configuração de credenciais pelo gestor.
          </p>
        </div>
      </header>

      <IntegracoesPainel />
    </div>
  );
}
