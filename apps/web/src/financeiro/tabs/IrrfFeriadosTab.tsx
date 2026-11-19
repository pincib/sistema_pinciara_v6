import { dataHojeSaoPaulo, formatarReais, TIPOS_FERIADO, type TipoFeriado } from "@pinciara/shared";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import { pbParaTextoPercentual } from "../../cadastros/cadastrosApi.js";
import { formatarDataPtBr } from "../../design/formatadores.js";
import {
  Botao,
  CampoForm,
  EstadoTela,
  FaixaPendencia,
  TabelaDados,
  useToast,
} from "../../design/index.js";
import {
  atualizarFeriadosApi,
  type FaixaIrrfDto,
  type FeriadoDto,
  listarFeriadosApi,
  listarIrrfApi,
} from "../financeiroApi.js";

export function IrrfFeriadosTab() {
  const { notificar } = useToast();
  const anoAtual = Number.parseInt(dataHojeSaoPaulo().slice(0, 4), 10);
  const [ano, setAno] = useState(anoAtual);
  const [avisoIrrf, setAvisoIrrf] = useState("");
  const [faixas, setFaixas] = useState<FaixaIrrfDto[]>([]);
  const [feriados, setFeriados] = useState<FeriadoDto[]>([]);
  const [novaData, setNovaData] = useState(`${anoAtual}-12-25`);
  const [novaDesc, setNovaDesc] = useState("");
  const [novoTipo, setNovoTipo] = useState<TipoFeriado>("nacional");
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [irrfRes, ferRes] = await Promise.all([listarIrrfApi(), listarFeriadosApi(ano)]);
      setAvisoIrrf(irrfRes.aviso_validacao);
      setFaixas(irrfRes.dados);
      setFeriados(ferRes.dados);
    } catch (causa) {
      setErro(
        causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar tabelas de apoio.",
      );
    } finally {
      setCarregando(false);
    }
  }, [ano]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function adicionarFeriado(e: FormEvent) {
    e.preventDefault();
    if (!novaData || novaDesc.trim().length < 2) {
      notificar("erro", "Informe data e descrição do feriado.");
      return;
    }
    const lista = [
      ...feriados.filter((f) => f.data !== novaData),
      { data: novaData, descricao: novaDesc.trim(), tipo: novoTipo },
    ];
    try {
      const res = await atualizarFeriadosApi({ ano, feriados: lista });
      setFeriados(res.dados);
      setNovaDesc("");
      notificar("sucesso", "Calendário de feriados atualizado.");
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao salvar feriados.",
      );
    }
  }

  async function removerFeriado(data: string) {
    const lista = feriados.filter((f) => f.data !== data);
    try {
      const res = await atualizarFeriadosApi({ ano, feriados: lista });
      setFeriados(res.dados);
      notificar("sucesso", "Feriado removido do calendário do ano.");
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao remover feriado.",
      );
    }
  }

  if (carregando) {
    return <EstadoTela estado="carregando" titulo="Carregando IRRF e feriados..." />;
  }
  if (erro) {
    return <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />;
  }

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <section className="cartao" style={{ display: "grid", gap: 12 }}>
        <h3 style={{ margin: 0, fontSize: 15 }}>Tabela progressiva de IRRF (repasse PF)</h3>
        {avisoIrrf ? <FaixaPendencia mensagem={`Atenção contábil (P2): ${avisoIrrf}`} /> : null}
        <TabelaDados
          legenda="Faixas de IRRF por vigência"
          linhas={faixas}
          obterId={(f) => `${f.vigencia_inicio}-${f.faixa}`}
          colunas={[
            {
              chave: "vig",
              titulo: "Vigência",
              renderizar: (f) => formatarDataPtBr(f.vigencia_inicio),
            },
            { chave: "faixa", titulo: "Faixa", numerica: true, renderizar: (f) => f.faixa },
            {
              chave: "inf",
              titulo: "Limite inferior",
              numerica: true,
              renderizar: (f) => formatarReais(BigInt(f.limite_inferior_centavos)),
            },
            {
              chave: "sup",
              titulo: "Limite superior",
              numerica: true,
              renderizar: (f) =>
                f.limite_superior_centavos
                  ? formatarReais(BigInt(f.limite_superior_centavos))
                  : "Acima",
            },
            {
              chave: "aliq",
              titulo: "Alíquota (%)",
              numerica: true,
              renderizar: (f) => pbParaTextoPercentual(f.aliquota_pb),
            },
            {
              chave: "ded",
              titulo: "Dedução",
              numerica: true,
              renderizar: (f) => formatarReais(BigInt(f.deducao_centavos)),
            },
          ]}
        />
      </section>

      <section className="cartao" style={{ display: "grid", gap: 12 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <h3 style={{ margin: 0, fontSize: 15 }}>Feriados bancários / locais</h3>
          <CampoForm
            rotulo="Ano"
            renderControle={({ id }) => (
              <input
                id={id}
                type="number"
                min={2020}
                max={2040}
                value={ano}
                onChange={(e) => {
                  const n = Number.parseInt(e.target.value, 10);
                  if (Number.isFinite(n)) {
                    setAno(n);
                  }
                }}
              />
            )}
          />
        </div>

        <form
          onSubmit={(e) => void adicionarFeriado(e)}
          style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}
        >
          <CampoForm
            rotulo="Data"
            renderControle={({ id }) => (
              <input
                id={id}
                type="date"
                value={novaData}
                onChange={(e) => setNovaData(e.target.value)}
                required
              />
            )}
          />
          <CampoForm
            rotulo="Descrição"
            renderControle={({ id }) => (
              <input
                id={id}
                type="text"
                value={novaDesc}
                onChange={(e) => setNovaDesc(e.target.value)}
                required
              />
            )}
          />
          <CampoForm
            rotulo="Tipo"
            renderControle={({ id }) => (
              <select
                id={id}
                value={novoTipo}
                onChange={(e) => setNovoTipo(e.target.value as TipoFeriado)}
              >
                {TIPOS_FERIADO.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}
          />
          <Botao type="submit" tamanho="sm">
            Adicionar feriado
          </Botao>
        </form>

        <TabelaDados
          legenda="Feriados cadastrados para o ano"
          linhas={feriados}
          obterId={(f) => f.data}
          colunas={[
            { chave: "data", titulo: "Data", renderizar: (f) => formatarDataPtBr(f.data) },
            { chave: "desc", titulo: "Descrição", renderizar: (f) => f.descricao },
            { chave: "tipo", titulo: "Tipo", renderizar: (f) => f.tipo },
            {
              chave: "acoes",
              titulo: "Ações",
              renderizar: (f) => (
                <Botao tamanho="sm" variante="perigo" onClick={() => void removerFeriado(f.data)}>
                  Remover
                </Botao>
              ),
            },
          ]}
        />
      </section>
    </div>
  );
}
