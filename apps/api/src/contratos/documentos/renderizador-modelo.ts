import PDFDocument from "pdfkit";

export const LACUNA_MODELO = "____________";

export function renderizarTextoModelo(
  template: string,
  variaveis: Readonly<Record<string, string | null | undefined>>,
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_, chave: string) => {
    const val = variaveis[chave];
    if (val === undefined || val === null || val.trim() === "") {
      return LACUNA_MODELO;
    }
    return val.trim();
  });
}

export async function gerarPdfDocumentoTexto(
  titulo: string,
  subtitulo: string,
  corpo: string,
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      margin: 48,
      size: "A4",
      compress: false,
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.font("Helvetica-Bold").fontSize(14).text(titulo);
    doc.font("Helvetica").fontSize(9).text(subtitulo);
    doc.moveDown(0.8);
    doc
      .moveTo(doc.page.margins.left, doc.y)
      .lineTo(doc.page.width - doc.page.margins.right, doc.y)
      .stroke();
    doc.moveDown(0.8);

    doc.font("Helvetica").fontSize(10.5);
    const linhas = corpo.split(/\r?\n/);
    for (const linha of linhas) {
      if (linha.trim() === "") {
        doc.moveDown(0.5);
      } else {
        doc.text(linha, { lineGap: 3 });
      }
    }

    doc.end();
  });
}
