import { ArrowLeft, ExternalLink, MessageSquare, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { ErroApiCliente, type RespostaSessao, temPermissaoSessao } from "../api/cliente.js";
import { formatarDataHoraPtBr } from "../design/formatadores.js";
import { Botao, CampoForm, EstadoTela, FaixaPendencia, useToast } from "../design/index.js";
import {
  atualizarModeloAtualizacaoApi,
  type CartaoBimestralDto,
  gerarWhatsappProprietarioApi,
  type LinkWhatsappProprietarioDto,
  type ModeloMensagemDto,
  moverCartaoBimestralApi,
  obterModeloAtualizacaoApi,
  obterQuadroAtualizacaoApi,
  reativarImovelProprietarioApi,
  registrarWhatsappProprietarioApi,
} from "./negociosApi.js";

function renderizarMensagemLocal(template: string, nome: string): string {
  return template.replace(/\{\{\s*nome\s*\}\}/g, nome);
}

export function ProprietarioNegociosPainel({
  cartao,
  modeloInicial,
  podeEscrever,
  podeGerenciar,
  aoAtualizar,
}: {
  cartao: CartaoBimestralDto;
  modeloInicial?: ModeloMensagemDto | null;
  podeEscrever: boolean;
  podeGerenciar: boolean;
  aoAtualizar: () => Promise<void> | void;
}) {
  const { notificar } = useToast();
  const [modelo, setModelo] = useState<ModeloMensagemDto | null>(modeloInicial ?? null);
  const [mensagemTexto, setMensagemTexto] = useState(() =>
    modeloInicial ? renderizarMensagemLocal(modeloInicial.texto, cartao.proprietario_nome) : "",
  );
  const [ddi, setDdi] = useState("55");
  const [ddd, setDdd] = useState("");
  const [linkWa, setLinkWa] = useState<LinkWhatsappProprietarioDto | null>(null);
  const [sugestaoMover, setSugestaoMover] = useState<{
    cartao_id: number;
    versao_atual: number;
  } | null>(null);
  const [modeloEdicao, setModeloEdicao] = useState(modeloInicial?.texto ?? "");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let ativo = true;
    if (modeloInicial) {
      setModelo(modeloInicial);
      setModeloEdicao(modeloInicial.texto);
      setMensagemTexto(renderizarMensagemLocal(modeloInicial.texto, cartao.proprietario_nome));
      return;
    }
    obterModeloAtualizacaoApi()
      .then((m) => {
        if (!ativo) {
          return;
        }
        setModelo(m);
        setModeloEdicao(m.texto);
        setMensagemTexto(renderizarMensagemLocal(m.texto, cartao.proprietario_nome));
      })
      .catch(() => {
        /* silencioso quando sem permissão ou indisponível */
      });
    return () => {
      ativo = false;
    };
  }, [cartao.proprietario_nome, modeloInicial]);

  async function reativarImovel(imovelId: number, codigo: string) {
    setOcupado(true);
    try {
      await reativarImovelProprietarioApi(cartao.proprietario_pessoa_id, imovelId);
      notificar("sucesso", `Imóvel ${codigo} reativado no acervo.`);
      await aoAtualizar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao reativar imóvel.",
      );
    } finally {
      setOcupado(false);
    }
  }

  async function gerarWhatsapp() {
    setOcupado(true);
    try {
      const res = await gerarWhatsappProprietarioApi(cartao.proprietario_pessoa_id, {
        ...(ddi.trim() ? { ddi: ddi.trim() } : {}),
        ...(ddd.trim() ? { ddd: ddd.trim() } : {}),
        ...(mensagemTexto.trim() ? { texto: mensagemTexto.trim() } : {}),
      });
      setLinkWa(res);
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao montar link WhatsApp.",
      );
    } finally {
      setOcupado(false);
    }
  }

  async function registrarContato() {
    setOcupado(true);
    try {
      const res = await registrarWhatsappProprietarioApi(cartao.proprietario_pessoa_id);
      notificar("sucesso", "Contato WhatsApp registrado no histórico do ciclo.");
      if (res.sugestao_mover) {
        setSugestaoMover({
          cartao_id: res.sugestao_mover.cartao_id,
          versao_atual: res.sugestao_mover.versao_atual,
        });
      }
      await aoAtualizar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao registrar contato.",
      );
    } finally {
      setOcupado(false);
    }
  }

  async function aceitarSugestaoContatado() {
    if (!sugestaoMover) {
      return;
    }
    setOcupado(true);
    try {
      await moverCartaoBimestralApi(sugestaoMover.cartao_id, {
        coluna: "contatado",
        versao: sugestaoMover.versao_atual,
      });
      setSugestaoMover(null);
      notificar("sucesso", "Proprietário movido para Contatado.");
      await aoAtualizar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao mover cartão para Contatado.",
      );
    } finally {
      setOcupado(false);
    }
  }

  async function salvarModelo(restaurarOriginal = false) {
    setOcupado(true);
    try {
      const atualizado = await atualizarModeloAtualizacaoApi(
        restaurarOriginal ? { restaurar_original: true } : { texto: modeloEdicao },
      );
      setModelo(atualizado);
      setModeloEdicao(atualizado.texto);
      setMensagemTexto(renderizarMensagemLocal(atualizado.texto, cartao.proprietario_nome));
      notificar(
        "sucesso",
        restaurarOriginal
          ? "Modelo restaurado para o texto padrão."
          : `Modelo atualizado (versão ${atualizado.versao}).`,
      );
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao salvar modelo.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="cartao" style={{ display: "grid", gap: 6, fontSize: 13 }}>
        <div>
          <strong>Proprietário:</strong> {cartao.proprietario_nome} ({cartao.proprietario_codigo})
        </div>
        <div>
          <strong>Telefone:</strong> {cartao.proprietario_telefone ?? "Não cadastrado"} |{" "}
          <strong>Coluna atual:</strong> {cartao.coluna} | <strong>Imóveis ativos:</strong>{" "}
          {cartao.total_imoveis_ativos}
        </div>
        <div>
          <strong>Último contato:</strong> {formatarDataHoraPtBr(cartao.ultimo_contato_em)} |{" "}
          <strong>Última atualização:</strong> {formatarDataHoraPtBr(cartao.ultimo_atualizado_em)}
        </div>
      </div>

      <section className="cartao" aria-label="Imóveis inativos para reativação">
        <h2 style={{ margin: "0 0 8px", fontSize: 14 }}>
          Imóveis inativos do proprietário ({cartao.imoveis_inativos.length})
        </h2>
        {cartao.imoveis_inativos.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>
            Nenhum imóvel inativo pendente de reativação.
          </p>
        ) : (
          <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 8 }}>
            {cartao.imoveis_inativos.map((im) => (
              <li
                key={im.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                  padding: "6px 8px",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius)",
                  fontSize: 13,
                }}
              >
                <span>
                  <strong>{im.codigo}</strong> · {im.logradouro}, {im.numero}
                </span>
                {podeEscrever ? (
                  <Botao
                    tamanho="sm"
                    variante="secundario"
                    disabled={ocupado}
                    aria-label={`Reativar imóvel ${im.codigo}`}
                    onClick={() => void reativarImovel(im.id, im.codigo)}
                  >
                    Reativar imóvel
                  </Botao>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        className="cartao"
        aria-label="Contato via WhatsApp"
        style={{ display: "grid", gap: 10 }}
      >
        <h2 style={{ margin: 0, fontSize: 14 }}>Mensagem pronta e link WhatsApp</h2>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <CampoForm
            rotulo="DDI"
            renderControle={({ id }) => (
              <input
                id={id}
                type="text"
                className="campo-input"
                value={ddi}
                onChange={(e) => setDdi(e.target.value)}
              />
            )}
          />
          <CampoForm
            rotulo="DDD alternativo"
            renderControle={({ id }) => (
              <input
                id={id}
                type="text"
                className="campo-input"
                placeholder="Ex.: 21"
                value={ddd}
                onChange={(e) => setDdd(e.target.value)}
              />
            )}
          />
        </div>
        <CampoForm
          rotulo="Mensagem personalizada para este envio"
          linhaCheia
          renderControle={({ id }) => (
            <textarea
              id={id}
              className="campo-textarea"
              rows={3}
              value={mensagemTexto}
              onChange={(e) => setMensagemTexto(e.target.value)}
            />
          )}
        />
        <div className="lista-acoes">
          <Botao
            tamanho="sm"
            variante="primario"
            icone={<MessageSquare size={14} aria-hidden="true" />}
            disabled={ocupado || !cartao.proprietario_telefone}
            onClick={() => void gerarWhatsapp()}
          >
            Gerar link WhatsApp
          </Botao>
          {podeEscrever ? (
            <Botao
              tamanho="sm"
              variante="secundario"
              disabled={ocupado}
              onClick={() => void registrarContato()}
            >
              Registrar contato realizado
            </Botao>
          ) : null}
        </div>

        {linkWa?.url.startsWith("https://") ? (
          <div
            style={{
              padding: 10,
              border: "1px solid var(--border)",
              borderRadius: "var(--radius)",
              display: "grid",
              gap: 6,
              fontSize: 13,
            }}
          >
            <div>
              <strong>Destino:</strong> +{linkWa.telefone_wa}
            </div>
            <a
              href={linkWa.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primario btn-sm"
              style={{ justifySelf: "start" }}
            >
              Abrir WhatsApp <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>
        ) : null}

        {sugestaoMover ? (
          <FaixaPendencia
            mensagem="Contato registrado enquanto o cartão está em Atualizar. Deseja mover para Contatado?"
            acao={
              <Botao
                tamanho="sm"
                disabled={ocupado}
                onClick={() => void aceitarSugestaoContatado()}
              >
                Mover para Contatado
              </Botao>
            }
          />
        ) : null}
      </section>

      {podeGerenciar && modelo ? (
        <section
          className="cartao"
          aria-label="Modelo padrão da equipe"
          style={{ display: "grid", gap: 10 }}
        >
          <h2 style={{ margin: 0, fontSize: 14 }}>
            Modelo padrão da atualização bimestral (v{modelo.versao})
          </h2>
          <CampoForm
            rotulo="Texto padrão (suporta {{nome}})"
            linhaCheia
            renderControle={({ id }) => (
              <textarea
                id={id}
                className="campo-textarea"
                rows={3}
                value={modeloEdicao}
                onChange={(e) => setModeloEdicao(e.target.value)}
              />
            )}
          />
          <div className="lista-acoes">
            <Botao tamanho="sm" disabled={ocupado} onClick={() => void salvarModelo(false)}>
              Salvar modelo padrão
            </Botao>
            <Botao
              tamanho="sm"
              variante="secundario"
              icone={<RotateCcw size={14} aria-hidden="true" />}
              disabled={ocupado}
              onClick={() => void salvarModelo(true)}
            >
              Restaurar padrão
            </Botao>
          </div>
        </section>
      ) : null}
    </div>
  );
}

export function ProprietarioNegociosPage({ sessao }: { sessao: RespostaSessao }) {
  const { id } = useParams();
  const propId = Number.parseInt(id ?? "", 10);
  const podeEscrever = temPermissaoSessao(sessao, "negocios", "escrever");
  const podeGerenciar = temPermissaoSessao(sessao, "negocios", "gerenciar");

  const [cartao, setCartao] = useState<CartaoBimestralDto | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const q = await obterQuadroAtualizacaoApi();
      const todos = [
        ...q.colunas.atualizar,
        ...q.colunas.contatado,
        ...q.colunas.atualizado,
        ...q.colunas.retirado,
      ];
      const encontrado = todos.find((c) => c.proprietario_pessoa_id === propId) ?? null;
      if (!encontrado) {
        setErro("Proprietário não localizado no ciclo bimestral aberto.");
      } else {
        setCartao(encontrado);
      }
    } catch (causa) {
      setErro(
        causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar ficha do proprietário.",
      );
    } finally {
      setCarregando(false);
    }
  }, [propId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Carregando atualização do proprietário..." />;
  }
  if (erro || !cartao) {
    return (
      <EstadoTela
        estado="erro"
        mensagem={erro ?? "Proprietário indisponível"}
        onTentarNovamente={() => void carregar()}
      />
    );
  }

  return (
    <section aria-labelledby="titulo-prop-negocios" style={{ display: "grid", gap: 16 }}>
      <header className="lista-cabecalho">
        <div>
          <h1 id="titulo-prop-negocios" className="titulo-pagina" style={{ margin: 0 }}>
            {cartao.proprietario_nome} · Atualização bimestral
          </h1>
          <p className="texto-apoio">
            Reativação de imóveis inativos e envio manual assistido via WhatsApp.
          </p>
        </div>
        <Link to="/negocios" className="btn btn-secundario">
          <ArrowLeft size={15} aria-hidden="true" /> Voltar para Negócios
        </Link>
      </header>

      <ProprietarioNegociosPainel
        cartao={cartao}
        podeEscrever={podeEscrever}
        podeGerenciar={podeGerenciar}
        aoAtualizar={carregar}
      />
    </section>
  );
}
