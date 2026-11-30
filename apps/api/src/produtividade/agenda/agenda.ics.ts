function formatarUtcIcs(data: Date): string {
  const ano = data.getUTCFullYear();
  const mes = String(data.getUTCMonth() + 1).padStart(2, "0");
  const dia = String(data.getUTCDate()).padStart(2, "0");
  const hora = String(data.getUTCHours()).padStart(2, "0");
  const min = String(data.getUTCMinutes()).padStart(2, "0");
  const seg = String(data.getUTCSeconds()).padStart(2, "0");
  return `${ano}${mes}${dia}T${hora}${min}${seg}Z`;
}

function escaparTextoIcs(texto: string): string {
  return texto
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

export interface EventoParaIcs {
  id: number;
  titulo: string;
  descricao: string | null;
  inicio: Date;
  fim: Date;
  atualizado_em: Date;
}

export function gerarCalendarioIcs(
  eventos: readonly EventoParaIcs[],
  agora: Date = new Date(),
  nomeCalendario = "Plataforma Pinciara Agenda",
): string {
  const dtStamp = formatarUtcIcs(agora);
  const linhas: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Pinciara//Plataforma v6//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escaparTextoIcs(nomeCalendario)}`,
  ];

  for (const ev of eventos) {
    linhas.push("BEGIN:VEVENT");
    linhas.push(`UID:evento-${ev.id}@pinciara.local`);
    linhas.push(`DTSTAMP:${dtStamp}`);
    linhas.push(`DTSTART:${formatarUtcIcs(ev.inicio)}`);
    linhas.push(`DTEND:${formatarUtcIcs(ev.fim)}`);
    linhas.push(`LAST-MODIFIED:${formatarUtcIcs(ev.atualizado_em)}`);
    linhas.push(`SUMMARY:${escaparTextoIcs(ev.titulo)}`);
    if (ev.descricao) {
      linhas.push(`DESCRIPTION:${escaparTextoIcs(ev.descricao)}`);
    }
    linhas.push("END:VEVENT");
  }

  linhas.push("END:VCALENDAR");
  return `${linhas.join("\r\n")}\r\n`;
}
