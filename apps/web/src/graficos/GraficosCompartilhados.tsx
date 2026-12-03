import { formatarPontosBase, formatarReais } from "@pinciara/shared";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  IndicadorProprietariosResposta,
  TotaisAdministrativoDto,
  TotaisComercialDto,
  TotaisFinanceiroDto,
} from "../dashboards/indicadoresApi.js";
import { GraficoFunil } from "../design/index.js";
import { GraficoCartao } from "./GraficoCartao.js";

function centavosParaEscalaReais(centavos: string): number {
  const bruto = BigInt(centavos || "0") / 100n;
  return Number.parseInt(bruto.toString(), 10);
}

function pbParaEscalaPorcento(pb: number): number {
  return Math.trunc(pb / 100);
}

const ESTILO_EIXO = { fill: "var(--muted)", fontSize: 12 };
const ESTILO_TOOLTIP = {
  backgroundColor: "var(--surface)",
  borderColor: "var(--border)",
  color: "var(--text)",
  borderRadius: "var(--radius)",
  fontSize: 12,
};

export function GraficoPrevistoAtrasado({
  categorias,
  previstoDados,
  atrasadoDados,
  carregando = false,
}: {
  categorias: readonly string[];
  previstoDados: readonly string[];
  atrasadoDados: readonly string[];
  carregando?: boolean;
}) {
  const linhas = categorias.map((comp, idx) => {
    const prevStr = previstoDados[idx] ?? "0";
    const atrStr = atrasadoDados[idx] ?? "0";
    return {
      competencia: comp,
      previstoEscala: centavosParaEscalaReais(prevStr),
      atrasadoEscala: centavosParaEscalaReais(atrStr),
      previstoCentavos: prevStr,
      atrasadoCentavos: atrStr,
    };
  });

  return (
    <GraficoCartao
      titulo="Previsto x Atrasado por competência"
      subtitulo="Valores nominais de cobranças em reais na janela selecionada"
      carregando={carregando}
      dados={linhas}
      csvNomeArquivo="previsto-vs-atrasado"
      colunasTabela={[
        { chave: "competencia", titulo: "Competência" },
        {
          chave: "previstoCentavos",
          titulo: "Previsto",
          numerica: true,
          formatar: (l) => formatarReais(BigInt(l.previstoCentavos)),
        },
        {
          chave: "atrasadoCentavos",
          titulo: "Atrasado",
          numerica: true,
          formatar: (l) => formatarReais(BigInt(l.atrasadoCentavos)),
        },
      ]}
    >
      <AreaChart data={linhas}>
        <defs>
          <linearGradient id="grad-previsto" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--s1)" stopOpacity={0.35} />
            <stop offset="95%" stopColor="var(--s1)" stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="grad-atrasado" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--danger)" stopOpacity={0.35} />
            <stop offset="95%" stopColor="var(--danger)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis dataKey="competencia" stroke="var(--border)" tick={ESTILO_EIXO} />
        <YAxis stroke="var(--border)" tick={ESTILO_EIXO} />
        <Tooltip
          contentStyle={ESTILO_TOOLTIP}
          formatter={(_val, nome, item) => {
            const p = item?.payload as (typeof linhas)[number] | undefined;
            if (!p) {
              return "";
            }
            return [
              nome === "Previsto"
                ? formatarReais(BigInt(p.previstoCentavos))
                : formatarReais(BigInt(p.atrasadoCentavos)),
              String(nome ?? ""),
            ];
          }}
        />
        <Legend />
        <Area
          type="monotone"
          dataKey="previstoEscala"
          name="Previsto"
          stroke="var(--s1)"
          strokeWidth={2}
          fill="url(#grad-previsto)"
        />
        <Area
          type="monotone"
          dataKey="atrasadoEscala"
          name="Atrasado"
          stroke="var(--danger)"
          strokeWidth={2}
          fill="url(#grad-atrasado)"
        />
      </AreaChart>
    </GraficoCartao>
  );
}

export function GraficoComposicaoFinanceira({
  total,
  carregando = false,
}: {
  total: TotaisFinanceiroDto;
  carregando?: boolean;
}) {
  const itens = [
    { item: "Previsto", centavos: total.previsto_centavos, cor: "var(--s1)" },
    { item: "Recebido", centavos: total.recebido_centavos, cor: "var(--ok)" },
    { item: "Atrasado", centavos: total.atrasado_centavos, cor: "var(--danger)" },
    { item: "Despesas", centavos: total.despesas_centavos, cor: "var(--warn)" },
    { item: "Repasses pend.", centavos: total.repasses_pendentes_centavos, cor: "var(--s3)" },
    { item: "Saldo razão", centavos: total.saldo_razao_centavos, cor: "var(--s4)" },
  ].map((x) => ({ ...x, valorEscala: centavosParaEscalaReais(x.centavos) }));

  return (
    <GraficoCartao
      titulo="Composição Financeira do Período (R$)"
      subtitulo="Comparativo entre previsão, baixas, atrasos, despesas, repasses e saldo do razão"
      carregando={carregando}
      dados={itens}
      csvNomeArquivo="composicao-financeira"
      colunasTabela={[
        { chave: "item", titulo: "Indicador" },
        {
          chave: "centavos",
          titulo: "Valor",
          numerica: true,
          formatar: (l) => formatarReais(BigInt(l.centavos)),
        },
      ]}
    >
      <BarChart data={itens}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis dataKey="item" stroke="var(--border)" tick={ESTILO_EIXO} />
        <YAxis stroke="var(--border)" tick={ESTILO_EIXO} />
        <Tooltip
          contentStyle={ESTILO_TOOLTIP}
          formatter={(_val, _nome, item) => {
            const p = item?.payload as (typeof itens)[number] | undefined;
            return p ? [formatarReais(BigInt(p.centavos)), p.item] : "";
          }}
        />
        <Bar dataKey="valorEscala" name="Valor (R$)" radius={[4, 4, 0, 0]}>
          {itens.map((entry) => (
            <Cell key={entry.item} fill={entry.cor} />
          ))}
        </Bar>
      </BarChart>
    </GraficoCartao>
  );
}

export function GraficoTaxasFinanceiras({
  total,
  comparacao,
  carregando = false,
}: {
  total: TotaisFinanceiroDto;
  comparacao?: TotaisFinanceiroDto;
  carregando?: boolean;
}) {
  const linhas = [
    {
      indicador: "Adimplência",
      atualEscala: pbParaEscalaPorcento(total.adimplencia_pb),
      atualPb: total.adimplencia_pb,
      anteriorEscala: comparacao ? pbParaEscalaPorcento(comparacao.adimplencia_pb) : 0,
      anteriorPb: comparacao ? comparacao.adimplencia_pb : 0,
      cor: "var(--ok)",
    },
    {
      indicador: "Pontualidade",
      atualEscala: pbParaEscalaPorcento(total.pontualidade_pb),
      atualPb: total.pontualidade_pb,
      anteriorEscala: comparacao ? pbParaEscalaPorcento(comparacao.pontualidade_pb) : 0,
      anteriorPb: comparacao ? comparacao.pontualidade_pb : 0,
      cor: "var(--s1)",
    },
    {
      indicador: "Inadimplência",
      atualEscala: pbParaEscalaPorcento(total.inadimplencia_pb),
      atualPb: total.inadimplencia_pb,
      anteriorEscala: comparacao ? pbParaEscalaPorcento(comparacao.inadimplencia_pb) : 0,
      anteriorPb: comparacao ? comparacao.inadimplencia_pb : 0,
      cor: "var(--danger)",
    },
  ];

  return (
    <GraficoCartao
      titulo="Taxas de Adimplência, Pontualidade e Inadimplência (%)"
      subtitulo="Percentuais consolidados no período"
      carregando={carregando}
      dados={linhas}
      csvNomeArquivo="taxas-financeiras"
      colunasTabela={[
        { chave: "indicador", titulo: "Indicador" },
        {
          chave: "atualPb",
          titulo: "Período atual",
          numerica: true,
          formatar: (l) => formatarPontosBase(l.atualPb),
        },
        ...(comparacao
          ? [
              {
                chave: "anteriorPb" as const,
                titulo: "Período anterior",
                numerica: true,
                formatar: (l: (typeof linhas)[number]) => formatarPontosBase(l.anteriorPb),
              },
            ]
          : []),
      ]}
    >
      <BarChart data={linhas}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis dataKey="indicador" stroke="var(--border)" tick={ESTILO_EIXO} />
        <YAxis domain={[0, 100]} stroke="var(--border)" tick={ESTILO_EIXO} />
        <Tooltip
          contentStyle={ESTILO_TOOLTIP}
          formatter={(_val, nome, item) => {
            const p = item?.payload as (typeof linhas)[number] | undefined;
            if (!p) {
              return "";
            }
            const pb = nome === "Período anterior" ? p.anteriorPb : p.atualPb;
            return [formatarPontosBase(pb), String(nome ?? "")];
          }}
        />
        <Legend />
        <Bar dataKey="atualEscala" name="Período atual (%)" fill="var(--s1)" radius={[4, 4, 0, 0]}>
          {linhas.map((entry) => (
            <Cell key={entry.indicador} fill={entry.cor} />
          ))}
        </Bar>
        {comparacao ? (
          <Bar
            dataKey="anteriorEscala"
            name="Período anterior (%)"
            fill="var(--muted)"
            radius={[4, 4, 0, 0]}
          />
        ) : null}
      </BarChart>
    </GraficoCartao>
  );
}

export function GraficoFunilComercial({
  categorias,
  valores,
  carregando = false,
}: {
  categorias: readonly string[];
  valores: readonly number[];
  carregando?: boolean;
}) {
  const linhas = categorias.map((etapa, idx) => ({
    etapa,
    quantidade: valores[idx] ?? 0,
  }));

  return (
    <GraficoCartao
      titulo="Funil de Leads por Etapa"
      subtitulo="Distribuição atual nas 7 etapas do funil comercial"
      carregando={carregando}
      dados={linhas}
      csvNomeArquivo="funil-comercial"
      usarResponsiveContainer={false}
      colunasTabela={[
        { chave: "etapa", titulo: "Etapa" },
        { chave: "quantidade", titulo: "Leads", numerica: true },
      ]}
    >
      <GraficoFunil
        ariaLabel="Funil de Leads por Etapa"
        etapas={linhas.map((l) => ({ rotulo: l.etapa, valor: l.quantidade }))}
      />
    </GraficoCartao>
  );
}

export function GraficoSlaComercial({
  total,
  carregando = false,
}: {
  total: TotaisComercialDto;
  carregando?: boolean;
}) {
  const linhas = [
    {
      status: "SLA cumprido",
      quantidade: total.sla_cumprido,
      taxaPb: total.sla_cumprido_pb,
      cor: "var(--ok)",
    },
    {
      status: "SLA estourado",
      quantidade: total.sla_estourado,
      taxaPb: Math.max(0, 10000 - total.sla_cumprido_pb),
      cor: "var(--warn)",
    },
  ];

  return (
    <GraficoCartao
      titulo="Cumprimento de SLA (1º contato)"
      subtitulo={`Taxa de SLA cumprido: ${formatarPontosBase(total.sla_cumprido_pb)}`}
      carregando={carregando}
      dados={linhas}
      csvNomeArquivo="sla-comercial"
      colunasTabela={[
        { chave: "status", titulo: "Situação" },
        { chave: "quantidade", titulo: "Leads", numerica: true },
        {
          chave: "taxaPb",
          titulo: "Percentual",
          numerica: true,
          formatar: (l) => formatarPontosBase(l.taxaPb),
        },
      ]}
    >
      <BarChart data={linhas}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis dataKey="status" stroke="var(--border)" tick={ESTILO_EIXO} />
        <YAxis allowDecimals={false} stroke="var(--border)" tick={ESTILO_EIXO} />
        <Tooltip contentStyle={ESTILO_TOOLTIP} />
        <Bar dataKey="quantidade" name="Leads" radius={[4, 4, 0, 0]}>
          {linhas.map((entry) => (
            <Cell key={entry.status} fill={entry.cor} />
          ))}
        </Bar>
      </BarChart>
    </GraficoCartao>
  );
}

export function GraficoDesfechoComercial({
  total,
  comparacao,
  carregando = false,
}: {
  total: TotaisComercialDto;
  comparacao?: TotaisComercialDto;
  carregando?: boolean;
}) {
  const linhas = [
    {
      categoria: "Ativos",
      atual: total.leads_ativos,
      anterior: comparacao?.leads_ativos ?? 0,
      cor: "var(--s1)",
    },
    {
      categoria: "Ganhos",
      atual: total.leads_ganhos,
      anterior: comparacao?.leads_ganhos ?? 0,
      cor: "var(--ok)",
    },
    {
      categoria: "Perdidos",
      atual: total.leads_perdidos,
      anterior: comparacao?.leads_perdidos ?? 0,
      cor: "var(--danger)",
    },
    {
      categoria: "Follow-ups pend.",
      atual: total.followups_pendentes,
      anterior: comparacao?.followups_pendentes ?? 0,
      cor: "var(--s3)",
    },
  ];

  return (
    <GraficoCartao
      titulo="Desfecho e Pipeline Comercial"
      subtitulo={`Conversão atual: ${formatarPontosBase(total.taxa_conversao_pb)}`}
      carregando={carregando}
      dados={linhas}
      csvNomeArquivo="desfecho-comercial"
      colunasTabela={[
        { chave: "categoria", titulo: "Categoria" },
        { chave: "atual", titulo: "Atual", numerica: true },
        ...(comparacao ? [{ chave: "anterior" as const, titulo: "Anterior", numerica: true }] : []),
      ]}
    >
      <BarChart data={linhas}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis dataKey="categoria" stroke="var(--border)" tick={ESTILO_EIXO} />
        <YAxis allowDecimals={false} stroke="var(--border)" tick={ESTILO_EIXO} />
        <Tooltip contentStyle={ESTILO_TOOLTIP} />
        <Legend />
        <Bar dataKey="atual" name="Período atual" fill="var(--s1)" radius={[4, 4, 0, 0]}>
          {linhas.map((entry) => (
            <Cell key={entry.categoria} fill={entry.cor} />
          ))}
        </Bar>
        {comparacao ? (
          <Bar
            dataKey="anterior"
            name="Período anterior"
            fill="var(--muted)"
            radius={[4, 4, 0, 0]}
          />
        ) : null}
      </BarChart>
    </GraficoCartao>
  );
}

const CORES_PORTAIS = [
  "var(--s1)",
  "var(--s2)",
  "var(--s3)",
  "var(--s4)",
  "var(--s5)",
  "var(--muted)",
];

export function GraficoPortaisComercial({
  portais,
  carregando = false,
}: {
  portais: Array<{ nome: string; quantidade: number }>;
  carregando?: boolean;
}) {
  return (
    <GraficoCartao
      titulo="Leads por portal de origem"
      subtitulo={`${portais.length} origem(ns) no período`}
      carregando={carregando}
      dados={portais}
      csvNomeArquivo="leads-por-portal"
      colunasTabela={[
        { chave: "nome", titulo: "Portal" },
        { chave: "quantidade", titulo: "Leads", numerica: true },
      ]}
    >
      <PieChart>
        <Pie
          data={portais}
          dataKey="quantidade"
          nameKey="nome"
          cx="50%"
          cy="50%"
          outerRadius="78%"
          stroke="var(--surface)"
          strokeWidth={2}
        >
          {portais.map((entry, i) => (
            <Cell
              key={entry.nome}
              fill={CORES_PORTAIS[i % CORES_PORTAIS.length] ?? "var(--muted)"}
            />
          ))}
        </Pie>
        <Tooltip contentStyle={ESTILO_TOOLTIP} />
        <Legend />
      </PieChart>
    </GraficoCartao>
  );
}

export function GraficoCarteiraImoveis({
  total,
  carregando = false,
}: {
  total: TotaisAdministrativoDto;
  carregando?: boolean;
}) {
  const linhas = [
    { situacao: "Locados", quantidade: total.imoveis_locados, cor: "var(--ok)" },
    { situacao: "Disponíveis", quantidade: total.imoveis_disponiveis, cor: "var(--s1)" },
    { situacao: "Pendentes", quantidade: total.imoveis_pendentes, cor: "var(--warn)" },
  ];

  return (
    <GraficoCartao
      titulo="Carteira de Imóveis"
      subtitulo={`Taxa de ocupação: ${formatarPontosBase(total.taxa_ocupacao_pb)} (${total.imoveis_total} ativos no catálogo)`}
      carregando={carregando}
      dados={linhas}
      csvNomeArquivo="carteira-imoveis"
      colunasTabela={[
        { chave: "situacao", titulo: "Situação" },
        { chave: "quantidade", titulo: "Quantidade", numerica: true },
      ]}
    >
      <PieChart>
        <Pie
          data={linhas}
          dataKey="quantidade"
          nameKey="situacao"
          cx="50%"
          cy="50%"
          innerRadius="50%"
          outerRadius="78%"
          paddingAngle={2}
          stroke="var(--surface)"
          strokeWidth={2}
        >
          {linhas.map((entry) => (
            <Cell key={entry.situacao} fill={entry.cor} />
          ))}
        </Pie>
        <Tooltip contentStyle={ESTILO_TOOLTIP} />
        <Legend />
      </PieChart>
    </GraficoCartao>
  );
}

export function GraficoCargaOperacional({
  total,
  carregando = false,
}: {
  total: TotaisAdministrativoDto;
  carregando?: boolean;
}) {
  const linhas = [
    { item: "Manut. abertas", quantidade: total.manutencoes_abertas, cor: "var(--s2)" },
    { item: "Manut. recorrentes", quantidade: total.manutencoes_recorrentes, cor: "var(--warn)" },
    { item: "Vistorias abertas", quantidade: total.vistorias_abertas, cor: "var(--s3)" },
    { item: "Contratos 60d", quantidade: total.contratos_a_vencer_60d, cor: "var(--s1)" },
    { item: "Seguros 30d", quantidade: total.seguros_a_vencer_30d, cor: "var(--danger)" },
  ];

  return (
    <GraficoCartao
      titulo="Carga Operacional Aberta"
      subtitulo="Chamados, vistorias, vencimentos contratuais em 60d e apólices em 30d"
      carregando={carregando}
      dados={linhas}
      csvNomeArquivo="carga-operacional"
      colunasTabela={[
        { chave: "item", titulo: "Demanda" },
        { chave: "quantidade", titulo: "Quantidade", numerica: true },
      ]}
    >
      <BarChart data={linhas}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis dataKey="item" stroke="var(--border)" tick={ESTILO_EIXO} />
        <YAxis allowDecimals={false} stroke="var(--border)" tick={ESTILO_EIXO} />
        <Tooltip contentStyle={ESTILO_TOOLTIP} />
        <Bar dataKey="quantidade" name="Demandas" radius={[4, 4, 0, 0]}>
          {linhas.map((entry) => (
            <Cell key={entry.item} fill={entry.cor} />
          ))}
        </Bar>
      </BarChart>
    </GraficoCartao>
  );
}

export function GraficoCadastrosPendentes({
  total,
  incluirContratos = true,
  carregando = false,
}: {
  total: TotaisAdministrativoDto;
  incluirContratos?: boolean;
  carregando?: boolean;
}) {
  const linhas = [
    { cadastro: "Imóveis pendentes", quantidade: total.imoveis_pendentes, cor: "var(--warn)" },
    { cadastro: "Pessoas pendentes", quantidade: total.pessoas_pendentes, cor: "var(--s5)" },
    ...(incluirContratos
      ? [{ cadastro: "Contratos ativos", quantidade: total.contratos_ativos, cor: "var(--ok)" }]
      : []),
  ];

  return (
    <GraficoCartao
      titulo={incluirContratos ? "Cadastros Pendentes e Contratos Ativos" : "Cadastros Pendentes"}
      subtitulo="Registros incompletos aguardando conclusão cadastral frente à base ativa"
      carregando={carregando}
      dados={linhas}
      csvNomeArquivo="cadastros-pendentes"
      colunasTabela={[
        { chave: "cadastro", titulo: "Grupo" },
        { chave: "quantidade", titulo: "Quantidade", numerica: true },
      ]}
    >
      <BarChart data={linhas}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis dataKey="cadastro" stroke="var(--border)" tick={ESTILO_EIXO} />
        <YAxis allowDecimals={false} stroke="var(--border)" tick={ESTILO_EIXO} />
        <Tooltip contentStyle={ESTILO_TOOLTIP} />
        <Bar dataKey="quantidade" name="Registros" radius={[4, 4, 0, 0]}>
          {linhas.map((entry) => (
            <Cell key={entry.cadastro} fill={entry.cor} />
          ))}
        </Bar>
      </BarChart>
    </GraficoCartao>
  );
}

function GraficoBarrasSimples({
  titulo,
  subtitulo,
  csv,
  rotulo,
  linhas,
  carregando = false,
}: {
  titulo: string;
  subtitulo: string;
  csv: string;
  rotulo: string;
  linhas: Array<{ item: string; quantidade: number; cor: string }>;
  carregando?: boolean;
}) {
  return (
    <GraficoCartao
      titulo={titulo}
      subtitulo={subtitulo}
      carregando={carregando}
      dados={linhas}
      csvNomeArquivo={csv}
      colunasTabela={[
        { chave: "item", titulo: rotulo },
        { chave: "quantidade", titulo: "Quantidade", numerica: true },
      ]}
    >
      <BarChart data={linhas}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis dataKey="item" stroke="var(--border)" tick={ESTILO_EIXO} />
        <YAxis allowDecimals={false} stroke="var(--border)" tick={ESTILO_EIXO} />
        <Tooltip contentStyle={ESTILO_TOOLTIP} />
        <Bar dataKey="quantidade" name="Proprietários" radius={[4, 4, 0, 0]}>
          {linhas.map((entry) => (
            <Cell key={entry.item} fill={entry.cor} />
          ))}
        </Bar>
      </BarChart>
    </GraficoCartao>
  );
}

export function GraficoImoveisPorProprietario({
  dados,
  carregando,
}: {
  dados: IndicadorProprietariosResposta;
  carregando?: boolean;
}) {
  const cores = ["var(--s1)", "var(--s2)", "var(--s3)"];
  return (
    <GraficoBarrasSimples
      titulo="Imóveis por Proprietário"
      subtitulo={`${dados.total.sem_imovel} proprietário(s) sem imóvel ativo vinculado`}
      csv="imoveis-por-proprietario"
      rotulo="Faixa"
      linhas={dados.distribuicao.map((d, i) => ({
        item: d.faixa,
        quantidade: d.quantidade,
        cor: cores[i] ?? "var(--s1)",
      }))}
      {...(carregando !== undefined ? { carregando } : {})}
    />
  );
}

export function GraficoAtualizacaoBimestral({
  bimestral,
  carregando,
}: {
  bimestral: NonNullable<IndicadorProprietariosResposta["bimestral"]>;
  carregando?: boolean;
}) {
  return (
    <GraficoBarrasSimples
      titulo="Atualização Bimestral"
      subtitulo="Proprietários por coluna no ciclo aberto de Negócios"
      csv="atualizacao-bimestral"
      rotulo="Coluna"
      linhas={[
        { item: "Atualizar", quantidade: bimestral.atualizar, cor: "var(--warn)" },
        { item: "Contatado", quantidade: bimestral.contatado, cor: "var(--s1)" },
        { item: "Atualizado", quantidade: bimestral.atualizado, cor: "var(--ok)" },
        { item: "Retirado", quantidade: bimestral.retirado, cor: "var(--muted)" },
        { item: "Inválido", quantidade: bimestral.invalido, cor: "var(--danger)" },
      ]}
      {...(carregando !== undefined ? { carregando } : {})}
    />
  );
}

export function GraficoQualidadeContato({
  dados,
  carregando,
}: {
  dados: IndicadorProprietariosResposta;
  carregando?: boolean;
}) {
  return (
    <GraficoBarrasSimples
      titulo="Qualidade do Cadastro"
      subtitulo={`Lacunas de contato entre ${dados.total.proprietarios_total} proprietários`}
      csv="qualidade-cadastro-proprietarios"
      rotulo="Lacuna"
      linhas={[
        { item: "Sem telefone", quantidade: dados.total.sem_telefone, cor: "var(--danger)" },
        { item: "Sem e-mail", quantidade: dados.total.sem_email, cor: "var(--warn)" },
        { item: "Sem PIX/conta", quantidade: dados.total.sem_dados_bancarios, cor: "var(--s5)" },
        { item: "Pendentes", quantidade: dados.total.pendentes, cor: "var(--s3)" },
      ]}
      {...(carregando !== undefined ? { carregando } : {})}
    />
  );
}

export function GraficoTopProprietarios({
  dados,
  carregando,
}: {
  dados: IndicadorProprietariosResposta;
  carregando?: boolean;
}) {
  return (
    <GraficoBarrasSimples
      titulo="Top 10 Proprietários"
      subtitulo="Proprietários com mais imóveis ativos vinculados"
      csv="top-proprietarios"
      rotulo="Proprietário"
      linhas={dados.top.map((p) => ({
        item: `${p.codigo} · ${p.nome}`,
        quantidade: p.imoveis,
        cor: "var(--s1)",
      }))}
      {...(carregando !== undefined ? { carregando } : {})}
    />
  );
}
