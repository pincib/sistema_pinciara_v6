import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ErroApiCliente } from "../api/cliente.js";
import {
  type LeadInteressadoDto,
  listarLeadsInteressadosApi,
  notificarOportunidadeApi,
} from "../comercial/comercialApi.js";
import { Botao, EstadoTela, TabelaDados, useToast } from "../design/index.js";
import { criarAgendaEventoApi } from "../produtividade/produtividadeApi.js";

function mensagemErro(causa: unknown, padrao: string): string {
  return causa instanceof ErroApiCliente || causa instanceof Error ? causa.message : padrao;
}

// Tarefa para hoje às 9h (1h); se já passou, fica para amanhã.
export function horarioTarefa(agora = new Date()): { inicio: string; fim: string } {
  const inicio = new Date(agora);
  inicio.setHours(9, 0, 0, 0);
  if (inicio <= agora) {
    inicio.setDate(inicio.getDate() + 1);
  }
  return {
    inicio: inicio.toISOString(),
    fim: new Date(inicio.getTime() + 60 * 60 * 1000).toISOString(),
  };
}

export function OportunidadesImovelAba({
  imovelId,
  imovelCodigo,
  podeEscrever,
}: {
  imovelId: number;
  imovelCodigo: string;
  podeEscrever: boolean;
}) {
  const { notificar } = useToast();
  const [resultado, setResultado] = useState<{
    leads: LeadInteressadoDto[];
    via_ia: boolean;
  } | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    setResultado(null);
    setErro(null);
    listarLeadsInteressadosApi(imovelId)
      .then((r) => ativo && setResultado(r))
      .catch((e) => ativo && setErro(mensagemErro(e, "Falha ao buscar oportunidades")));
    return () => {
      ativo = false;
    };
  }, [imovelId]);

  async function notificarLead(l: LeadInteressadoDto): Promise<void> {
    try {
      const r = await notificarOportunidadeApi(l.lead_id, imovelId);
      notificar("sucesso", r.criado ? "Notificação criada." : "Essa notificação já existia.");
    } catch (e) {
      notificar("erro", mensagemErro(e, "Falha ao notificar"));
    }
  }

  async function criarTarefa(l: LeadInteressadoDto): Promise<void> {
    try {
      await criarAgendaEventoApi({
        titulo: `Nova oportunidade: imóvel ${imovelCodigo} para ${l.nome}`,
        descricao: l.motivo,
        ...horarioTarefa(),
        visibilidade: "privado",
        imovel_id: imovelId,
        lead_id: l.lead_id,
      });
      notificar("sucesso", "Tarefa criada na agenda.");
    } catch (e) {
      notificar("erro", mensagemErro(e, "Falha ao criar tarefa"));
    }
  }

  if (erro) {
    return <EstadoTela estado="erro" mensagem={erro} />;
  }
  if (!resultado) {
    return <EstadoTela estado="carregando" titulo="Buscando leads com perfil..." />;
  }
  if (resultado.leads.length === 0) {
    return <EstadoTela estado="vazio" titulo="Nenhum lead com perfil para este imóvel" />;
  }
  return (
    <>
      {resultado.via_ia ? null : <p>IA indisponível: lista ordenada só por localização e tipo.</p>}
      <TabelaDados
        legenda="Leads com perfil para este imóvel"
        linhas={resultado.leads}
        obterId={(l) => l.lead_id}
        colunas={[
          {
            chave: "nome",
            titulo: "Lead",
            renderizar: (l) => <Link to={`/comercial/leads/${l.lead_id}`}>{l.nome}</Link>,
          },
          {
            chave: "etapa",
            titulo: "Etapa",
            renderizar: (l) => (l.motivo_perda ? `${l.etapa} (${l.motivo_perda})` : l.etapa),
          },
          { chave: "motivo", titulo: "Motivo", renderizar: (l) => l.motivo },
          {
            chave: "acoes",
            titulo: "Ações",
            renderizar: (l) =>
              podeEscrever ? (
                <>
                  <Botao onClick={() => void notificarLead(l)}>Notificar</Botao>{" "}
                  <Botao onClick={() => void criarTarefa(l)}>Criar tarefa</Botao>
                </>
              ) : null,
          },
        ]}
      />
    </>
  );
}
