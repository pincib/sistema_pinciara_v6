export const INTEGRACOES_NOMES = [
  "boleto_pix",
  "nfse",
  "whatsapp_api",
  "assinatura",
  "portais",
] as const;

export type IntegracaoNome = (typeof INTEGRACOES_NOMES)[number];

export interface ResultadoIntegracaoDesligada {
  nome: IntegracaoNome;
  titulo: string;
  status: "Desligado";
  afirmaEnvio: false;
  motivo: string;
}

export interface GatewayBoletoPixPort {
  emitirCobranca(entrada: { cobrancaId: number }): Promise<ResultadoIntegracaoDesligada>;
}

export interface EmissorNfsePort {
  emitirNotaFiscal(entrada: { competencia: string }): Promise<ResultadoIntegracaoDesligada>;
}

export interface ProvedorWhatsappApiPort {
  enviarMensagemApi(entrada: { telefone: string }): Promise<ResultadoIntegracaoDesligada>;
}

export interface ProvedorAssinaturaDigitalPort {
  solicitarAssinatura(entrada: { contratoId: number }): Promise<ResultadoIntegracaoDesligada>;
}

export interface PublicadorPortaisPort {
  sincronizarImovel(entrada: { imovelId: number }): Promise<ResultadoIntegracaoDesligada>;
}
