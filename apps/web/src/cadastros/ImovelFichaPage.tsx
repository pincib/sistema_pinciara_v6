import { comodidadesPara, imovelAptoOportunidade, ROTULO_CARACTERISTICA } from "@pinciara/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  ErroApiCliente,
  moduloAtivoSessao,
  type RespostaSessao,
  temPermissaoSessao,
} from "../api/cliente.js";
import { formatarDataHoraPtBr } from "../design/formatadores.js";
import {
  BarraAbas,
  Botao,
  ConfirmacaoDialog,
  EstadoTela,
  FaixaPendencia,
  SeloStatus,
  TabelaDados,
  useToast,
} from "../design/index.js";
import { NotasVinculadasSecao } from "../produtividade/NotasVinculadasSecao.js";
import { AnexosImovelAba } from "./AnexosImovelAba.js";
import {
  apagarImovelApi,
  buscarImovelApi,
  concluirImovelApi,
  type ImovelDto,
  listarHistoricoCodigoImovelApi,
  listarPlacasImovelApi,
  listarRelacionadosImovelApi,
  pbParaTextoPercentual,
} from "./cadastrosApi.js";
import { OportunidadesImovelAba } from "./OportunidadesImovelAba.js";

const ABAS_HUB = [
  { id: "proprietarios", rotulo: "Proprietários", modulo: null },
  { id: "contratos", rotulo: "Contratos", modulo: "contratos" },
  { id: "placas", rotulo: "Placas", modulo: "placas" },
  { id: "cobrancas", rotulo: "Cobranças", modulo: "financeiro" },
  { id: "anexos", rotulo: "Anexos", modulo: "anexos" },
  { id: "oportunidades", rotulo: "Oportunidades", modulo: "comercial" },
  { id: "manutencoes", rotulo: "Manutenções", modulo: "operacoes" },
  { id: "vistorias", rotulo: "Vistorias", modulo: "operacoes" },
  { id: "seguros", rotulo: "Seguros", modulo: "operacoes" },
  { id: "tributos", rotulo: "Tributos", modulo: "operacoes" },
  { id: "timeline", rotulo: "Linha do tempo", modulo: null },
  { id: "descricao", rotulo: "Descrição", modulo: null },
  { id: "caracteristicas", rotulo: "Características", modulo: null },
] as const;

type AbaHubId = (typeof ABAS_HUB)[number]["id"];

export function ImovelFichaPage({ sessao }: { sessao: RespostaSessao }) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notificar } = useToast();
  const podeEscrever = temPermissaoSessao(sessao, "cadastros", "escrever");
  const podeGerenciar = temPermissaoSessao(sessao, "cadastros", "gerenciar");

  const [imovel, setImovel] = useState<ImovelDto | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [aba, setAba] = useState<AbaHubId>("proprietarios");
  const [confirmarExcluir, setConfirmarExcluir] = useState(false);

  const abasVisiveis = useMemo(
    () =>
      ABAS_HUB.filter(
        (a) =>
          (!a.modulo || moduloAtivoSessao(sessao, a.modulo)) &&
          (a.id !== "oportunidades" || (imovel !== null && imovelAptoOportunidade(imovel))),
      ),
    [sessao, imovel],
  );

  useEffect(() => {
    if (!abasVisiveis.some((a) => a.id === aba)) {
      setAba("proprietarios");
    }
  }, [aba, abasVisiveis]);

  const [historico, setHistorico] = useState<Array<{ codigo: string; substituido_em: string }>>([]);
  const [dadosAba, setDadosAba] = useState<Array<Record<string, unknown>>>([]);
  const [carregandoAba, setCarregandoAba] = useState(false);

  const carregar = useCallback(async () => {
    if (!id) {
      return;
    }
    setCarregando(true);
    setErro(null);
    try {
      const idNum = Number.parseInt(id, 10);
      const [im, hist] = await Promise.all([
        buscarImovelApi(idNum, false),
        listarHistoricoCodigoImovelApi(idNum).catch(() => []),
      ]);
      setImovel(im);
      setHistorico(hist);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar imóvel.");
    } finally {
      setCarregando(false);
    }
  }, [id]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    if (!imovel) {
      return;
    }
    const abaDef = ABAS_HUB.find((a) => a.id === aba);
    if (abaDef?.modulo && !moduloAtivoSessao(sessao, abaDef.modulo)) {
      setDadosAba([]);
      return;
    }
    if (
      aba === "proprietarios" ||
      aba === "timeline" ||
      aba === "descricao" ||
      aba === "caracteristicas" ||
      aba === "anexos" ||
      aba === "oportunidades"
    ) {
      return;
    }

    let ativo = true;
    setCarregandoAba(true);
    const carregarRelacionado = async () => {
      if (aba === "placas") {
        return (await listarPlacasImovelApi(imovel.id)) as unknown as Array<
          Record<string, unknown>
        >;
      }
      const mapa: Record<string, string> = {
        contratos: `/contratos?imovel_id=${imovel.id}`,
        cobrancas: `/cobrancas?imovel_id=${imovel.id}`,
        manutencoes: `/manutencoes?imovel_id=${imovel.id}`,
        vistorias: `/vistorias?imovel_id=${imovel.id}`,
        seguros: `/seguros?imovel_id=${imovel.id}`,
        tributos: `/tributos?imovel_id=${imovel.id}`,
      };
      const rota = mapa[aba];
      return rota ? listarRelacionadosImovelApi(rota) : [];
    };

    carregarRelacionado()
      .then((res) => {
        if (ativo) {
          setDadosAba(res);
        }
      })
      .catch(() => {
        if (ativo) {
          setDadosAba([]);
        }
      })
      .finally(() => {
        if (ativo) {
          setCarregandoAba(false);
        }
      });

    return () => {
      ativo = false;
    };
  }, [aba, imovel, sessao]);

  async function concluirPendente(): Promise<void> {
    if (!imovel) {
      return;
    }
    try {
      const atualizado = await concluirImovelApi(imovel.id, imovel.versao);
      setImovel(atualizado);
      notificar("sucesso", "Cadastro do imóvel concluído.");
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Falha ao concluir.");
    }
  }

  async function excluirImovel(): Promise<void> {
    if (!imovel) {
      return;
    }
    try {
      await apagarImovelApi(imovel.id);
      notificar("sucesso", "Imóvel enviado para a lixeira.");
      navigate("/cadastros/imoveis");
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Falha ao excluir.");
    } finally {
      setConfirmarExcluir(false);
    }
  }

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Carregando ficha do imóvel..." />;
  }
  if (erro || !imovel) {
    return (
      <EstadoTela
        estado="erro"
        mensagem={erro ?? "Imóvel não encontrado"}
        onTentarNovamente={() => void carregar()}
      />
    );
  }

  return (
    <section aria-labelledby="titulo-ficha-imovel">
      <header className="lista-cabecalho" style={{ marginBottom: 16 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h1 id="titulo-ficha-imovel" className="titulo-pagina" style={{ margin: 0 }}>
              {imovel.codigo} - {imovel.logradouro}, {imovel.numero}
            </h1>
            <SeloStatus
              tom={imovel.locado ? "info" : "ok"}
              texto={imovel.locado ? "Locado" : "Disponível"}
            />
            {imovel.pendente ? <SeloStatus tom="aviso" texto="Pendente" /> : null}
          </div>
          <p className="texto-apoio">
            {imovel.tipo_imovel} | {imovel.pretensao} | {imovel.cidade}/{imovel.estado} | Chaves:{" "}
            {imovel.local_chaves}
          </p>
        </div>

        <div className="lista-acoes">
          {podeEscrever && imovel.pendente ? (
            <Botao variante="primario" onClick={() => void concluirPendente()}>
              Concluir cadastro
            </Botao>
          ) : null}
          {podeEscrever ? (
            <Botao onClick={() => navigate(`/cadastros/imoveis/${imovel.id}/editar`)}>Editar</Botao>
          ) : null}
          {podeGerenciar ? (
            <Botao variante="perigo" onClick={() => setConfirmarExcluir(true)}>
              Mover para lixeira
            </Botao>
          ) : null}
        </div>
      </header>

      {imovel.pendente ? (
        <div style={{ marginBottom: 14 }}>
          <FaixaPendencia mensagem="Cadastro marcado como pendente. Revise os dados obrigatórios e clique em Concluir cadastro." />
        </div>
      ) : null}

      <BarraAbas
        abas={abasVisiveis}
        ativa={aba}
        rotulo="Abas do imóvel"
        onMudar={setAba}
        idPrefixo="tab-imovel"
      />

      {aba === "proprietarios" ? (
        <TabelaDados
          legenda="Proprietários vinculados ao imóvel"
          linhas={imovel.proprietarios}
          obterId={(p) => p.pessoa_id}
          colunas={[
            {
              chave: "codigo",
              titulo: "Código",
              renderizar: (p) => <Link to={`/cadastros/pessoas/${p.pessoa_id}`}>{p.codigo}</Link>,
            },
            { chave: "nome", titulo: "Nome", renderizar: (p) => p.nome },
            {
              chave: "cota",
              titulo: "Cota (%)",
              numerica: true,
              renderizar: (p) => `${pbParaTextoPercentual(p.cota_pb)}%`,
            },
          ]}
        />
      ) : aba === "timeline" ? (
        <div className="cartao">
          <h2 className="titulo-pagina">Linha do tempo do imóvel</h2>
          <p className="texto-apoio">
            Criado em {formatarDataHoraPtBr(imovel.criado_em)} | Última atualização em{" "}
            {formatarDataHoraPtBr(imovel.atualizado_em)}
          </p>
          {historico.length > 0 ? (
            <ul style={{ marginTop: 10 }}>
              {historico.map((h) => (
                <li key={`${h.codigo}-${h.substituido_em}`}>
                  Código anterior registrado: <strong>{h.codigo}</strong> (
                  {formatarDataHoraPtBr(h.substituido_em)})
                </li>
              ))}
            </ul>
          ) : (
            <p className="texto-apoio" style={{ marginTop: 8 }}>
              Sem alterações anteriores de código.
            </p>
          )}
        </div>
      ) : aba === "descricao" ? (
        imovel.descricao ? (
          <div className="cartao">
            <h2 className="titulo-pagina">Descrição do imóvel</h2>
            <p style={{ whiteSpace: "pre-wrap", maxWidth: "72ch", lineHeight: 1.6, marginTop: 12 }}>
              {imovel.descricao}
            </p>
          </div>
        ) : (
          <EstadoTela
            estado="vazio"
            titulo="Nenhuma descrição cadastrada"
            descricao="Descreva como o imóvel é para consultar aqui sem abrir dados confidenciais."
            acao={
              podeEscrever ? (
                <Botao onClick={() => navigate(`/cadastros/imoveis/${imovel.id}/editar`)}>
                  Adicionar descrição
                </Botao>
              ) : undefined
            }
          />
        )
      ) : aba === "caracteristicas" ? (
        <CaracteristicasImovel imovel={imovel} />
      ) : aba === "anexos" ? (
        <AnexosImovelAba imovelId={imovel.id} podeEscrever={podeEscrever} />
      ) : aba === "oportunidades" ? (
        <OportunidadesImovelAba
          imovelId={imovel.id}
          imovelCodigo={imovel.codigo}
          podeEscrever={temPermissaoSessao(sessao, "comercial", "escrever")}
        />
      ) : carregandoAba ? (
        <EstadoTela estado="carregando" titulo="Carregando registros vinculados..." />
      ) : dadosAba.length === 0 ? (
        <EstadoTela estado="vazio" titulo="Nenhum registro vinculado nesta aba" />
      ) : (
        <TabelaDados
          legenda={`Registros de ${aba}`}
          linhas={dadosAba}
          obterId={(r) => String(r.id ?? r.codigo ?? JSON.stringify(r))}
          colunas={[
            {
              chave: "codigo",
              titulo: "Identificação",
              renderizar: (r) => String(r.codigo ?? r.id ?? "-"),
            },
            {
              chave: "status",
              titulo: "Status / Tipo",
              renderizar: (r) => String(r.status ?? r.categoria ?? r.tipo ?? "-"),
            },
          ]}
        />
      )}

      <NotasVinculadasSecao vinculo={{ imovel_id: imovel.id }} />

      <ConfirmacaoDialog
        aberto={confirmarExcluir}
        titulo="Mover imóvel para lixeira"
        mensagem={`Enviar ${imovel.codigo} para a lixeira?`}
        destrutiva
        onConfirmar={() => void excluirImovel()}
        onCancelar={() => setConfirmarExcluir(false)}
      />
    </section>
  );
}

function CaracteristicasImovel({ imovel }: { imovel: ImovelDto }) {
  const det = imovel.detalhes;
  const valores = Object.entries(det.caracteristicas ?? {}).filter(([, v]) => v);
  const numeros = (
    [
      ["Quartos", det.quartos],
      ["Banheiros", det.banheiros],
      ["Salas", det.salas],
      ["Lavabos", det.lavabos],
      ["Vagas cobertas", det.vagas_cobertas],
      ["Vagas descobertas", det.vagas_descobertas],
    ] as const
  ).filter(([, v]) => v !== null && v !== undefined && v !== 0);
  const grupos = comodidadesPara(imovel.finalidade, imovel.tipo_imovel)
    .map((g) => ({ titulo: g.titulo, marcados: g.itens.filter((i) => det[g.coluna]?.[i.chave]) }))
    .filter((g) => g.marcados.length > 0);

  if (valores.length === 0 && numeros.length === 0 && grupos.length === 0) {
    return <EstadoTela estado="vazio" titulo="Nenhuma característica cadastrada" />;
  }
  return (
    <div className="cartao">
      <dl
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
          gap: 12,
        }}
      >
        {[
          ...numeros.map(([r, v]) => [r, String(v)] as const),
          ...valores.map(([k, v]) => [ROTULO_CARACTERISTICA[k] ?? k, v] as const),
        ].map(([rotulo, v]) => (
          <div key={rotulo}>
            <dt className="texto-apoio">{rotulo}</dt>
            <dd style={{ margin: 0, whiteSpace: "pre-wrap" }}>{v}</dd>
          </div>
        ))}
      </dl>
      {grupos.map((g) => (
        <p key={g.titulo} style={{ marginTop: 12 }}>
          <strong>{g.titulo}:</strong> {g.marcados.map((i) => i.rotulo).join(", ")}
        </p>
      ))}
    </div>
  );
}
