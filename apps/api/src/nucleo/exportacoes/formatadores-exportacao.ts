import { DominioErro, formatarReais } from "@pinciara/shared";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";

export type TipoColunaExportacao = "texto" | "dinheiro" | "data" | "booleano";

export interface ColunaExportacao {
  chave: string;
  titulo: string;
  tipo?: TipoColunaExportacao;
}

export function converterParaCentavos(valor: unknown): bigint {
  if (typeof valor === "bigint") {
    return valor;
  }
  if (typeof valor === "number" && Number.isInteger(valor)) {
    return BigInt(valor);
  }
  if (typeof valor === "string" && /^-?\d+$/.test(valor.trim())) {
    return BigInt(valor.trim());
  }
  throw new DominioErro("VALIDACAO", "Valor monetário inválido para exportação");
}

export function formatarDecimalCsv(centavos: bigint): string {
  const sinal = centavos < 0n ? "-" : "";
  const abs = centavos < 0n ? -centavos : centavos;
  const inteira = abs / 100n;
  const fracao = (abs % 100n).toString().padStart(2, "0");
  return `${sinal}${inteira.toString()},${fracao}`;
}

export function neutralizarFormulaPlanilha(texto: string): string {
  if (/^[=+\-@\t\r]/.test(texto)) {
    return `'${texto}`;
  }
  return texto;
}

function escaparCelulaCsv(valor: string): string {
  if (/[;"\r\n]/.test(valor)) {
    return `"${valor.replace(/"/g, '""')}"`;
  }
  return valor;
}

function formatarValorTexto(valor: unknown, tipo: TipoColunaExportacao): string {
  if (valor === null || valor === undefined) {
    return "";
  }
  if (tipo === "dinheiro") {
    return formatarReais(converterParaCentavos(valor));
  }
  if (tipo === "booleano") {
    return valor ? "Sim" : "Não";
  }
  if (valor instanceof Date) {
    return valor.toISOString().slice(0, 10);
  }
  return String(valor);
}

export function gerarCsvExportacao(
  colunas: readonly ColunaExportacao[],
  linhas: ReadonlyArray<Record<string, unknown>>,
): Buffer {
  const linhasTexto: string[] = [];
  linhasTexto.push(
    colunas.map((c) => escaparCelulaCsv(neutralizarFormulaPlanilha(c.titulo))).join(";"),
  );

  for (const linha of linhas) {
    const celulas = colunas.map((col) => {
      const bruto = linha[col.chave];
      if (col.tipo === "dinheiro" && bruto !== null && bruto !== undefined && bruto !== "") {
        return escaparCelulaCsv(formatarDecimalCsv(converterParaCentavos(bruto)));
      }
      const texto = formatarValorTexto(bruto, col.tipo ?? "texto");
      return escaparCelulaCsv(neutralizarFormulaPlanilha(texto));
    });
    linhasTexto.push(celulas.join(";"));
  }

  return Buffer.from(linhasTexto.join("\r\n"), "utf8");
}

export async function gerarXlsxExportacao(
  titulo: string,
  colunas: readonly ColunaExportacao[],
  linhas: ReadonlyArray<Record<string, unknown>>,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Plataforma Pinciara v6";
  workbook.created = new Date();

  const sheetName = titulo.replace(/[\\/*?:[\]]/g, " ").slice(0, 31) || "Exportacao";
  const ws = workbook.addWorksheet(sheetName);

  const cabecalhoRow = ws.addRow(colunas.map((c) => neutralizarFormulaPlanilha(c.titulo)));
  cabecalhoRow.font = { bold: true };

  for (const linha of linhas) {
    const valores = colunas.map((col) => {
      const bruto = linha[col.chave];
      const texto = formatarValorTexto(bruto, col.tipo ?? "texto");
      return col.tipo === "dinheiro" ? texto : neutralizarFormulaPlanilha(texto);
    });
    ws.addRow(valores);
  }

  for (let i = 0; i < colunas.length; i++) {
    const col = ws.getColumn(i + 1);
    const tituloLen = (colunas[i]?.titulo.length ?? 10) + 4;
    col.width = Math.max(14, Math.min(42, tituloLen));
  }

  const arrBuf = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrBuf);
}

export async function gerarPdfExportacao(
  titulo: string,
  colunas: readonly ColunaExportacao[],
  linhas: ReadonlyArray<Record<string, unknown>>,
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      margin: 32,
      size: "A4",
      layout: "landscape",
      compress: false,
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(14).font("Helvetica-Bold").text(`Pinciara — ${titulo}`);
    doc
      .fontSize(8)
      .font("Helvetica")
      .text(`Emitido em: ${new Date().toISOString()} • Registros: ${linhas.length}`);
    doc.moveDown(0.8);

    const larguraUtil = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const larguraCol = Math.floor(larguraUtil / Math.max(1, colunas.length));

    const desenharCabecalho = (yPos: number) => {
      doc.font("Helvetica-Bold").fontSize(8);
      for (let i = 0; i < colunas.length; i++) {
        doc.text(colunas[i]?.titulo ?? "", doc.page.margins.left + i * larguraCol, yPos, {
          width: larguraCol - 4,
          ellipsis: true,
        });
      }
      const linhaY = yPos + 13;
      doc
        .moveTo(doc.page.margins.left, linhaY)
        .lineTo(doc.page.width - doc.page.margins.right, linhaY)
        .stroke();
      return linhaY + 5;
    };

    let y = desenharCabecalho(doc.y);
    doc.font("Helvetica").fontSize(8);

    for (const linha of linhas) {
      if (y > doc.page.height - 48) {
        doc.addPage();
        y = desenharCabecalho(doc.page.margins.top);
        doc.font("Helvetica").fontSize(8);
      }
      for (let i = 0; i < colunas.length; i++) {
        const col = colunas[i];
        if (!col) continue;
        const texto = formatarValorTexto(linha[col.chave], col.tipo ?? "texto");
        doc.text(texto, doc.page.margins.left + i * larguraCol, y, {
          width: larguraCol - 4,
          ellipsis: true,
        });
      }
      y += 14;
    }

    doc.end();
  });
}
