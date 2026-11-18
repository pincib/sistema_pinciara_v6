import { describe, expect, it } from "vitest";
import { montarLinkWaMe } from "../../src/comercial/whatsapp.js";

describe("6.6 — Link WhatsApp wa.me com DDI 55 e codificação UTF-8", () => {
  it("normaliza telefone com DDI 55 e codifica acento e quebra de linha exatamente", () => {
    const res = montarLinkWaMe({
      telefone: "+55 (21) 99988-7766",
      mensagem: "Olá João!\nVisitação amanhã às 10h.",
    });
    expect(res.telefone_wa).toBe("5521999887766");
    expect(res.url).toBe(
      "https://wa.me/5521999887766?text=Ol%C3%A1%20Jo%C3%A3o!%0AVisita%C3%A7%C3%A3o%20amanh%C3%A3%20%C3%A0s%2010h.",
    );

    const trocouDdd = montarLinkWaMe({
      telefone: "5521999887766",
      ddd: "11",
      mensagem: "Oi",
    });
    expect(trocouDdd.telefone_wa).toBe("5511999887766");
  });
});
