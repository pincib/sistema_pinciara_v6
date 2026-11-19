export interface BlocoAjudaDefinicao {
  bloco: string;
  titulo: string;
  resumo: string;
  detalhes: string[];
}

export interface TermoGlossarioAjuda {
  termo: string;
  titulo: string;
  definicao: string;
}

export const BLOCOS_GUIA_AJUDA: readonly BlocoAjudaDefinicao[] = [
  {
    bloco: "contrato",
    titulo: "1. Contrato de Locação e Garantias",
    resumo:
      "O contrato vincula imóvel ativo, inquilino(s) com cotas somando 100% (10000 pontos-base) e garantia.",
    detalhes: [
      "Valores financeiros são registrados sempre em centavos (inteiros sem ponto flutuante) e percentuais em pontos-base.",
      "Contratos sem garantia ficam pendentes na fila de atenção até regularização.",
    ],
  },
  {
    bloco: "cobranca_prorata",
    titulo: "2. Cobrança Mensal e Pro Rata",
    resumo:
      "Todo mês ativo gera uma única cobrança por contrato e competência, com pro rata inclusivo nos dias de início e fim.",
    detalhes: [
      "Despesas com recobrança ativada entram como rubricas separadas na cobrança da competência.",
      "Após pagamento ou cancelamento, novas rubricas ficam bloqueadas; ajustes anteriores ao pagamento ajustam o nominal.",
    ],
  },
  {
    bloco: "baixa_encargos",
    titulo: "3. Baixa, Encargos de Atraso e Crédito",
    resumo:
      "A quitação calcula multa de 2% + juros de 1% a.m. pro rata die na data do pagamento e recusa baixa parcial.",
    detalhes: [
      "A operação usa trava transacional (SELECT FOR UPDATE) para evitar baixa duplicada.",
      "Valores pagos acima do devido são registrados automaticamente como crédito do contrato para o próximo ciclo.",
    ],
  },
  {
    bloco: "razao",
    titulo: "4. Livro Razão Imutável",
    resumo:
      "Toda entrada (recebimento), saída (repasse ou despesa) e estorno grava linha append-only encadeada por hash SHA-256.",
    detalhes: [
      "Triggers SQL bloqueiam qualquer UPDATE ou DELETE na tabela do razão.",
      "Estornos nunca apagam registros: criam um lançamento compensatório inverso preservando o histórico completo.",
    ],
  },
  {
    bloco: "repasse",
    titulo: "5. Repasse aos Proprietários e IRRF",
    resumo:
      "O repasse rateia a base entre proprietários pelo método do maior resto e deduz taxa de administração e IRRF.",
    detalhes: [
      "Regra P1 vigente até decisão final: multa e juros compõem a base do proprietário, mas a taxa de administração incide somente sobre o aluguel (regra a definir em caráter definitivo).",
      "Previsão padrão de 5 dias úteis após o pagamento, considerando a tabela de feriados.",
    ],
  },
  {
    bloco: "fechamento",
    titulo: "6. Fechamento de Mês e Conciliação",
    resumo:
      "O fechamento congela cobranças, baixas, despesas, anexos, repasses e razão da competência contra alterações.",
    detalhes: [
      "A conciliação OFX/CSV cruza lançamentos do extrato com o razão sem movimentar dinheiro automaticamente.",
      "Apenas o gestor pode reabrir um mês fechado mediante justificativa auditada.",
    ],
  },
];

export const GLOSSARIO_AJUDA: readonly TermoGlossarioAjuda[] = [
  {
    termo: "caucao",
    titulo: "Caução",
    definicao:
      "Modalidade de garantia locatícia registrada no contrato. Quanto à forma de devolução e correção monetária no encerramento: regra a definir na versão vigente.",
  },
  {
    termo: "reajuste",
    titulo: "Reajuste",
    definicao:
      "Atualização periódica do aluguel pela variação acumulada do índice contratado (IGP-M, IPCA, IVAR ou INPC) no aniversário (29/02 ajusta para 28/02), com trava padrão contra deflação.",
  },
  {
    termo: "multa",
    titulo: "Multa",
    definicao:
      "Multa moratória única de 2% sobre o nominal após o vencimento efetivo (calculada na data do pagamento) e multa rescisória proporcional aos dias restantes conforme Lei 8.245/91 art. 4º.",
  },
  {
    termo: "juros",
    titulo: "Juros",
    definicao:
      "Juros de mora de 1% ao mês calculados pro rata die (base de 30 dias) sobre o valor nominal entre o vencimento efetivo e a data de pagamento.",
  },
  {
    termo: "competencia",
    titulo: "Competência",
    definicao:
      "Mês de referência no formato AAAA-MM utilizado para agrupar cobranças, despesas, tributos e o fechamento contábil.",
  },
  {
    termo: "baixa",
    titulo: "Baixa",
    definicao:
      "Registro manual da quitação integral de uma cobrança na data do pagamento. Pagamentos parciais são recusados; excedentes viram crédito do contrato. Automação por API bancária: desligada na v6.",
  },
  {
    termo: "estorno",
    titulo: "Estorno",
    definicao:
      "Reversão auditada e append-only de uma baixa sem apagar o registro original. É bloqueado se o repasse correspondente já estiver transferido ou se o mês estiver fechado.",
  },
  {
    termo: "repasse",
    titulo: "Repasse",
    definicao:
      "Crédito líquido destinado aos proprietários em 5 dias úteis após a baixa, excluindo rubricas não repassáveis. Padrão atual inclui multa e juros na base do proprietário (incidência definitiva da taxa sobre encargos: regra a definir).",
  },
  {
    termo: "taxa_administracao",
    titulo: "Taxa de Administração",
    definicao:
      "Percentual contratado (em pontos-base) cobrado pela imobiliária sobre o valor do aluguel. Adição de taxa mínima fixa e incidência sobre multa/juros permanecem como regra a definir (padrão atual: somente percentual sobre aluguel).",
  },
  {
    termo: "conciliacao",
    titulo: "Conciliação",
    definicao:
      "Conferência entre linhas de extratos bancários OFX/CSV e movimentações do razão. Classifica em liquidado, divergente, não localizado, duplicado ou ignorado sem movimentar valores sozinha.",
  },
  {
    termo: "razao",
    titulo: "Razão",
    definicao:
      "Livro contábil imutável (append-only) com encadeamento criptográfico SHA-256 por lançamento, protegido por triggers no banco contra alteração ou exclusão.",
  },
  {
    termo: "fechamento",
    titulo: "Fechamento",
    definicao:
      "Bloqueio formal de uma competência concluída (erro 423 nas tentativas de escrita e trava SQL em tabelas e anexos), reversível somente por gestor com justificativa registrada.",
  },
  {
    termo: "centavos",
    titulo: "Centavos e Pontos-Base",
    definicao:
      "Todos os valores monetários são armazenados como inteiros de 1/100 de real (sem ponto flutuante) e percentuais como pontos-base (1% = 100 pb), com arredondamento meio centavo para cima. Regras contábeis pendentes de validação final (como tabela de IRRF vigente após 2024-02-01) seguem como regra a definir com o contador.",
  },
];
