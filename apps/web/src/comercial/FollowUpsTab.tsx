import { useState } from "react";
import { Link } from "react-router";
import { ErroApiCliente } from "../api/cliente.js";
import { Botao, Drawer, EstadoTela, SeloStatus, TabelaDados, useToast } from "../design/index.js";
import {
  alterarStatusFollowUpApi,
  atualizarLeadApi,
  gerarWhatsappLeadApi,
  type ImovelSugeridoDto,
  type LeadDto,
  type LeadFollowUpDto,
  sugerirImoveisSemelhantesApi,
} from "./comercialApi.js";

interface LinhaFollowUp {
  followUp: LeadFollowUpDto;
  lead: LeadDto;
}

const TOM_STATUS = { pendente: "aviso", concluido: "ok", cancelado: "neutro" } as const;

export function FollowUpsTab({
  leads,
  podeEscrever,
  aoAlterar,
}: {
  leads: LeadDto[];
  podeEscrever: boolean;
  aoAlterar: () => Promise<void>;
}) {
  const { notificar } = useToast();
  const [filtro, setFiltro] = useState<"pendente" | "todos">("pendente");
  const [alvo, setAlvo] = useState<LeadDto | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [sugestoes, setSugestoes] = useState<ImovelSugeridoDto[]>([]);
  const [viaIa, setViaIa] = useState(false);

  const linhas: LinhaFollowUp[] = leads
    .flatMap((lead) => lead.follow_ups.map((followUp) => ({ followUp, lead })))
    .filter((l) => filtro === "todos" || l.followUp.status === "pendente")
    .sort((a, b) => a.followUp.data_agendada.localeCompare(b.followUp.data_agendada));

  async function abrirSugestoes(lead: LeadDto) {
    setAlvo(lead);
    setSugestoes([]);
    setCarregando(true);
    try {
      const res = await sugerirImoveisSemelhantesApi(lead.id);
      setSugestoes(res.sugestoes);
      setViaIa(res.via_ia);
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao sugerir imóveis.",
      );
    } finally {
      setCarregando(false);
    }
  }

  async function alterarStatus(id: number, acao: "concluir" | "cancelar") {
    try {
      await alterarStatusFollowUpApi(id, acao);
      await aoAlterar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao atualizar.");
    }
  }

  async function copiarWhatsapp(lead: LeadDto, s: ImovelSugeridoDto) {
    const texto = `Olá ${lead.nome}, separei um imóvel que pode te interessar: ${s.codigo} (${s.endereco}). ${s.motivo}`;
    try {
      const res = await gerarWhatsappLeadApi(lead.id, { texto });
      await navigator.clipboard.writeText(res.mensagem);
      notificar("sucesso", "Texto copiado.");
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao copiar texto.");
    }
  }

  async function vincular(lead: LeadDto, s: ImovelSugeridoDto) {
    try {
      await atualizarLeadApi(lead.id, {
        versao: lead.versao,
        imoveis: [
          ...lead.imoveis.map((i) => ({
            imovel_id: i.imovel_id,
            prioridade: i.prioridade,
            interesse: i.interesse,
          })),
          {
            imovel_id: s.imovel_id,
            prioridade: Math.max(0, ...lead.imoveis.map((i) => i.prioridade)) + 1,
            interesse: "medio" as const,
          },
        ],
      });
      notificar("sucesso", `${s.codigo} vinculado ao lead.`);
      setAlvo(null);
      await aoAlterar();
    } catch (causa) {
      notificar("erro", causa instanceof ErroApiCliente ? causa.message : "Erro ao vincular.");
    }
  }

  return (
    <>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <Botao
          tamanho="sm"
          variante={filtro === "pendente" ? "primario" : "secundario"}
          onClick={() => setFiltro("pendente")}
        >
          Pendentes
        </Botao>
        <Botao
          tamanho="sm"
          variante={filtro === "todos" ? "primario" : "secundario"}
          onClick={() => setFiltro("todos")}
        >
          Todos
        </Botao>
      </div>

      {linhas.length === 0 ? (
        <EstadoTela
          estado="vazio"
          titulo="Nenhum follow-up"
          descricao="Nada para exibir neste filtro."
        />
      ) : (
        <TabelaDados
          legenda="Follow-ups dos leads"
          linhas={linhas}
          obterId={(l) => l.followUp.id}
          colunas={[
            {
              chave: "lead",
              titulo: "Lead",
              renderizar: (l) => (
                <Link to={`/comercial/leads/${l.lead.id}`} className="link-inline">
                  {l.lead.codigo} · {l.lead.nome}
                </Link>
              ),
            },
            { chave: "tipo", titulo: "Tipo", renderizar: (l) => l.followUp.tipo },
            {
              chave: "data",
              titulo: "Data",
              renderizar: (l) => l.followUp.data_agendada.slice(0, 10),
            },
            {
              chave: "corretor",
              titulo: "Corretor",
              renderizar: (l) => l.lead.corretor_nome ?? "-",
            },
            {
              chave: "status",
              titulo: "Status",
              renderizar: (l) => (
                <SeloStatus tom={TOM_STATUS[l.followUp.status]} texto={l.followUp.status} />
              ),
            },
            {
              chave: "acoes",
              titulo: "Ações",
              renderizar: (l) => (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <Botao tamanho="sm" onClick={() => void abrirSugestoes(l.lead)}>
                    Sugerir imóveis
                  </Botao>
                  {podeEscrever && l.followUp.status === "pendente" ? (
                    <>
                      <Botao
                        tamanho="sm"
                        variante="secundario"
                        onClick={() => void alterarStatus(l.followUp.id, "concluir")}
                      >
                        Concluir
                      </Botao>
                      <Botao
                        tamanho="sm"
                        variante="secundario"
                        onClick={() => void alterarStatus(l.followUp.id, "cancelar")}
                      >
                        Cancelar
                      </Botao>
                    </>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      )}

      <Drawer
        aberto={alvo !== null}
        titulo={alvo ? `Imóveis para ${alvo.nome}` : "Imóveis sugeridos"}
        onFechar={() => setAlvo(null)}
      >
        {carregando ? (
          <EstadoTela estado="carregando" titulo="Buscando imóveis..." />
        ) : sugestoes.length === 0 ? (
          <EstadoTela
            estado="vazio"
            titulo="Sem sugestões"
            descricao="Nenhum imóvel disponível parecido com o de interesse do lead."
          />
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            <small>
              {viaIa ? "Ranking feito por IA." : "Filtro por tipo e cidade (IA indisponível)."}
            </small>
            {sugestoes.map((s) => (
              <div key={s.imovel_id} className="cartao" style={{ display: "grid", gap: 6 }}>
                <strong>
                  {s.codigo} · {s.endereco}
                </strong>
                <span style={{ fontSize: 13 }}>
                  {[
                    s.bairro,
                    s.quartos != null ? `${s.quartos} quarto(s)` : null,
                    s.metragem_m2 ? `${s.metragem_m2} m²` : null,
                    `${s.vagas} vaga(s)`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <span style={{ fontSize: 13 }}>{s.motivo}</span>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {alvo?.telefone ? (
                    <Botao tamanho="sm" onClick={() => void copiarWhatsapp(alvo, s)}>
                      Copiar texto WhatsApp
                    </Botao>
                  ) : null}
                  {alvo && podeEscrever ? (
                    <Botao
                      tamanho="sm"
                      variante="secundario"
                      onClick={() => void vincular(alvo, s)}
                    >
                      Vincular ao lead
                    </Botao>
                  ) : null}
                  <Link
                    to={`/cadastros/imoveis/${s.imovel_id}`}
                    className="btn btn-secundario btn-sm"
                  >
                    Abrir imóvel
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </Drawer>
    </>
  );
}
