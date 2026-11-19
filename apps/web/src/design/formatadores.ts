const fmtData = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const fmtDataHora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatarDataPtBr(valor: string | Date | null | undefined): string {
  if (!valor) {
    return "-";
  }
  if (typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const [a, m, d] = valor.split("-");
    return `${d}/${m}/${a}`;
  }
  const dt = typeof valor === "string" ? new Date(valor) : valor;
  if (Number.isNaN(dt.getTime())) {
    return "-";
  }
  return fmtData.format(dt);
}

export function formatarDataHoraPtBr(valor: string | Date | null | undefined): string {
  if (!valor) {
    return "-";
  }
  const dt = typeof valor === "string" ? new Date(valor) : valor;
  if (Number.isNaN(dt.getTime())) {
    return "-";
  }
  return fmtDataHora.format(dt);
}
