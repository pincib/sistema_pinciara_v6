import {
  converterReaisParaCentavos,
  dataHojeSaoPaulo,
  formatarReais,
  TIPOS_TRIBUTO_IMOVEL,
  type TipoTributoImovel,
} from "@pinciara/shared";
import { Download } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { ErroApiCliente } from "../../api/cliente.js";
import { type ImovelDto, listarImoveisApi } from "../../cadastros/cadastrosApi.js";
import { formatarDataPtBr } from "../../design/formatadores.js";
import { Botao, CampoForm, Drawer, EstadoTela, TabelaDados, useToast } from "../../design/index.js";
import {
  baixarCsvTributosApi,
  criarIptuParceladoApi,
  criarTributoApi,
  listarTributosApi,
  type TributoDto,
} from "../operacoesApi.js";

export function TributosTab({ podeEscrever }: { podeEscrever: boolean }) {
  const { notificar } = useToast();
  const hoje = dataHojeSaoPaulo();
  const [lista, setLista] = useState<TributoDto[]>([]);
  const [imoveis, setImoveis] = useState<ImovelDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [drawerNovo, setDrawerNovo] = useState(false);
  const [parcelarIptu, setParcelarIptu] = useState(false);
  const [imovelId, setImovelId] = useState("");
  const [tipo, setTipo] = useState<TipoTributoImovel>("iptu");
  const [exercicio, setExercicio] = useState(hoje.slice(0, 4));
  const [valorTexto, setValorTexto] = useState("1000,00");
  const [cotas, setCotas] = useState("3");
  const [vencimento, setVencimento] = useState(hoje);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const [tRes, imvRes] = await Promise.all([
        listarTributosApi(),
        listarImoveisApi({ limite: 100 }).catch(() => ({ dados: [] as ImovelDto[] })),
      ]);
      setLista(tRes.dados);
      setImoveis(imvRes.dados);
    } catch (causa) {
      setErro(causa instanceof ErroApiCliente ? causa.message : "Erro ao carregar tributos.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!imovelId) {
      return;
    }
    try {
      const imvNum = Number.parseInt(imovelId, 10);
      const exNum = Number.parseInt(exercicio, 10);
      const valorCentavos = converterReaisParaCentavos(valorTexto).toString();
      if (parcelarIptu) {
        const res = await criarIptuParceladoApi({
          imovel_id: imvNum,
          exercicio: exNum,
          valor_total_centavos: valorCentavos,
          quantidade_cotas: Number.parseInt(cotas, 10) || 1,
          competencia_inicial: vencimento.slice(0, 7),
          dia_vencimento: Number.parseInt(vencimento.slice(8, 10), 10) || 10,
        });
        notificar("sucesso", `IPTU parcelado em ${res.cotas.length} cotas.`);
      } else {
        await criarTributoApi({
          imovel_id: imvNum,
          tipo,
          exercicio: exNum,
          vencimento,
          valor_centavos: valorCentavos,
        });
        notificar("sucesso", "Tributo lançado.");
      }
      setDrawerNovo(false);
      await carregar();
    } catch (causa) {
      notificar(
        "erro",
        causa instanceof ErroApiCliente ? causa.message : "Erro ao lançar tributo.",
      );
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <Botao
          variante="secundario"
          icone={<Download size={16} aria-hidden="true" />}
          onClick={() =>
            void baixarCsvTributosApi().catch((c) =>
              notificar("erro", c instanceof Error ? c.message : "Erro ao exportar CSV."),
            )
          }
        >
          Exportar relatório CSV (;)
        </Botao>
        {podeEscrever ? (
          <Botao onClick={() => setDrawerNovo(true)}>Lançar tributo / IPTU</Botao>
        ) : null}
      </div>

      {carregando ? (
        <EstadoTela estado="carregando" titulo="Carregando tributos..." />
      ) : erro ? (
        <EstadoTela estado="erro" mensagem={erro} onTentarNovamente={() => void carregar()} />
      ) : lista.length === 0 ? (
        <EstadoTela
          estado="vazio"
          titulo="Nenhum tributo lançado"
          descricao="Lance IPTU parcelado, taxa de lixo, FUNESBOM ou condomínio."
        />
      ) : (
        <TabelaDados
          legenda="Tributos por imóvel e cota"
          linhas={lista}
          obterId={(t) => t.id}
          colunas={[
            { chave: "imv", titulo: "Imóvel", renderizar: (t) => t.imovel_codigo },
            { chave: "tipo", titulo: "Tipo", renderizar: (t) => t.tipo },
            { chave: "ex", titulo: "Exercício", numerica: true, renderizar: (t) => t.exercicio },
            { chave: "cota", titulo: "Cota", numerica: true, renderizar: (t) => t.numero_cota },
            { chave: "comp", titulo: "Competência", renderizar: (t) => t.competencia },
            {
              chave: "venc",
              titulo: "Vencimento",
              renderizar: (t) => formatarDataPtBr(t.vencimento),
            },
            {
              chave: "val",
              titulo: "Valor",
              numerica: true,
              renderizar: (t) => formatarReais(BigInt(t.valor_centavos)),
            },
          ]}
        />
      )}

      <Drawer
        aberto={drawerNovo}
        titulo="Lançar tributo ou parcelamento de IPTU"
        onFechar={() => setDrawerNovo(false)}
      >
        <form onSubmit={(e) => void salvar(e)} style={{ display: "grid", gap: 12 }}>
          <CampoForm
            rotulo="Imóvel"
            obrigatorio
            renderControle={({ id, required }) => (
              <select
                id={id}
                value={imovelId}
                onChange={(e) => setImovelId(e.target.value)}
                required={required}
              >
                <option value="">Selecione...</option>
                {imoveis.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.codigo} · {i.logradouro}, {i.numero}
                  </option>
                ))}
              </select>
            )}
          />
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
            <input
              type="checkbox"
              checked={parcelarIptu}
              onChange={(e) => setParcelarIptu(e.target.checked)}
            />
            <span>Parcelar IPTU anual em cotas (centavos residuais nas primeiras cotas)</span>
          </label>
          {!parcelarIptu ? (
            <CampoForm
              rotulo="Tipo de tributo"
              renderControle={({ id }) => (
                <select
                  id={id}
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as TipoTributoImovel)}
                >
                  {TIPOS_TRIBUTO_IMOVEL.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              )}
            />
          ) : (
            <CampoForm
              rotulo="Quantidade de cotas"
              renderControle={({ id }) => (
                <input
                  id={id}
                  type="number"
                  min={1}
                  max={24}
                  value={cotas}
                  onChange={(e) => setCotas(e.target.value)}
                />
              )}
            />
          )}
          <CampoForm
            rotulo="Exercício (ano)"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="number"
                value={exercicio}
                onChange={(e) => setExercicio(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Valor (R$)"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="text"
                value={valorTexto}
                onChange={(e) => setValorTexto(e.target.value)}
                required={required}
              />
            )}
          />
          <CampoForm
            rotulo="Vencimento / 1ª competência"
            obrigatorio
            renderControle={({ id, required }) => (
              <input
                id={id}
                type="date"
                value={vencimento}
                onChange={(e) => setVencimento(e.target.value)}
                required={required}
              />
            )}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Botao type="button" variante="secundario" onClick={() => setDrawerNovo(false)}>
              Cancelar
            </Botao>
            <Botao type="submit">Salvar tributo</Botao>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
