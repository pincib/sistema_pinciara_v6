import { DominioErro } from "@pinciara/shared";

interface TipoDetectado {
  mime: string;
  extensoesCompativeis: readonly string[];
}

function extrairNomesEntradasZip(buffer: Buffer): string[] {
  const nomes: string[] = [];
  let offset = 0;
  while (offset + 30 <= buffer.length) {
    if (
      buffer[offset] !== 0x50 ||
      buffer[offset + 1] !== 0x4b ||
      buffer[offset + 2] !== 0x03 ||
      buffer[offset + 3] !== 0x04
    ) {
      break;
    }
    const nomeLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const compSize = buffer.readUInt32LE(offset + 18);
    const nomeInicio = offset + 30;
    const nomeFim = nomeInicio + nomeLen;
    if (nomeFim > buffer.length) {
      break;
    }
    nomes.push(buffer.subarray(nomeInicio, nomeFim).toString("utf8"));
    const proximo = nomeFim + extraLen + compSize;
    if (proximo <= offset) {
      break;
    }
    offset = proximo;
  }
  return nomes;
}

export function detectarTipoPorMagicBytes(buffer: Buffer): TipoDetectado | null {
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString("ascii") === "%PDF") {
    return { mime: "application/pdf", extensoesCompativeis: [".pdf"] };
  }

  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", extensoesCompativeis: [".jpg", ".jpeg"] };
  }

  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: "image/png", extensoesCompativeis: [".png"] };
  }

  if (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  ) {
    const entradas = extrairNomesEntradasZip(buffer);
    const temContentTypes =
      entradas.includes("[Content_Types].xml") || buffer.includes("[Content_Types].xml");
    if (!temContentTypes) {
      return null;
    }
    if (entradas.some((n) => n.startsWith("word/")) || buffer.includes("word/document.xml")) {
      return {
        mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        extensoesCompativeis: [".docx"],
      };
    }
    if (entradas.some((n) => n.startsWith("xl/")) || buffer.includes("xl/workbook.xml")) {
      return {
        mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        extensoesCompativeis: [".xlsx"],
      };
    }
  }

  return null;
}

export function validarMagicBytesEExtensao(buffer: Buffer, nomeOriginal: string): string {
  const detectado = detectarTipoPorMagicBytes(buffer);
  if (!detectado) {
    throw new DominioErro(
      "VALIDACAO",
      "Conteúdo do arquivo não corresponde a um formato aceito (PDF, JPG, PNG, DOCX, XLSX)",
    );
  }

  const lower = nomeOriginal.toLowerCase();
  const extBate = detectado.extensoesCompativeis.some((ext) => lower.endsWith(ext));
  if (!extBate) {
    throw new DominioErro(
      "VALIDACAO",
      `Conteúdo detectado (${detectado.mime}) não confere com a extensão do arquivo '${nomeOriginal}'`,
    );
  }

  return detectado.mime;
}

export function sanitizarNomeArquivoDownload(nomeOriginal: string): string {
  const apenasBase = nomeOriginal.split(/[/\\]/).pop() ?? "anexo";
  const limpo = apenasBase
    .replace(/\.\./g, "")
    .replace(/[\r\n"<>|:*?]/g, "_")
    .replace(/[^\x20-\x7E]/g, "_")
    .trim();
  return limpo.length > 0 ? limpo.slice(0, 120) : "anexo";
}
