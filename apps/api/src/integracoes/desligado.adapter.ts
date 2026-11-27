import { Injectable } from "@nestjs/common";
import { DominioErro } from "@pinciara/shared";
import type {
  EmissorNfsePort,
  GatewayBoletoPixPort,
  IntegracaoNome,
  ProvedorAssinaturaDigitalPort,
  ProvedorWhatsappApiPort,
  PublicadorPortaisPort,
  ResultadoIntegracaoDesligada,
} from "./contratos.js";

const CATALOGO_DESLIGADO: Record<IntegracaoNome, { titulo: string; motivo: string }> = {
  boleto_pix: {
    titulo: "Gateway Boleto e Pix",
    motivo: "Sem credencial bancária configurada nesta versão",
  },
  nfse: {
    titulo: "NFS-e (Niterói / Nacional)",
    motivo: "Certificado A1/credencial municipal não configurada",
  },
  whatsapp_api: {
    titulo: "WhatsApp API Oficial",
    motivo: "Canal automático desligado; utilização somente via link manual wa.me",
  },
  assinatura: {
    titulo: "Assinatura Eletrônica",
    motivo: "Sem credencial de provedor de assinatura configurada",
  },
  portais: {
    titulo: "Portais Imobiliários",
    motivo: "Sem credencial de publicação em portais configurada",
  },
};

function respostaDesligada(nome: IntegracaoNome): ResultadoIntegracaoDesligada {
  const cfg = CATALOGO_DESLIGADO[nome];
  return {
    nome,
    titulo: cfg.titulo,
    status: "Desligado",
    afirmaEnvio: false,
    motivo: cfg.motivo,
  };
}

@Injectable()
export class AdaptadoresDesligados
  implements
    GatewayBoletoPixPort,
    EmissorNfsePort,
    ProvedorWhatsappApiPort,
    ProvedorAssinaturaDigitalPort,
    PublicadorPortaisPort
{
  listar(): ResultadoIntegracaoDesligada[] {
    return (Object.keys(CATALOGO_DESLIGADO) as IntegracaoNome[]).map(respostaDesligada);
  }

  testar(nome: string): never {
    if (!Object.hasOwn(CATALOGO_DESLIGADO, nome)) {
      throw new DominioErro("NAO_ENCONTRADO", `Integração '${nome}' não cadastrada`);
    }
    const item = respostaDesligada(nome as IntegracaoNome);
    throw new DominioErro("DESLIGADO", `${item.titulo} indisponível: ${item.motivo}`, {
      detalhes: {
        nome: item.nome,
        status: item.status,
        afirmaEnvio: false,
      },
    });
  }

  async emitirCobranca(_entrada: { cobrancaId: number }): Promise<ResultadoIntegracaoDesligada> {
    return respostaDesligada("boleto_pix");
  }

  async emitirNotaFiscal(_entrada: { competencia: string }): Promise<ResultadoIntegracaoDesligada> {
    return respostaDesligada("nfse");
  }

  async enviarMensagemApi(_entrada: { telefone: string }): Promise<ResultadoIntegracaoDesligada> {
    return respostaDesligada("whatsapp_api");
  }

  async solicitarAssinatura(_entrada: {
    contratoId: number;
  }): Promise<ResultadoIntegracaoDesligada> {
    return respostaDesligada("assinatura");
  }

  async sincronizarImovel(_entrada: { imovelId: number }): Promise<ResultadoIntegracaoDesligada> {
    return respostaDesligada("portais");
  }
}
