import { describe, expect, it } from "vitest";
import {
  buildQuoteEmailHtml,
  buildQuoteEmailSubject,
  buildQuoteShareMessage
} from "@/lib/quote-sharing";

describe("quote-sharing", () => {
  const context = {
    clinicName: "CoVet Centro",
    clinicEmail: "contato@covet.com",
    clinicPhone: "(11) 4000-1234",
    clinicWhatsappPhone: "(11) 99999-1234",
    customerName: "Maria",
    petName: "Luna",
    quoteLabel: "#1032",
    totalLabel: "R$ 350,00",
    validityLabel: "07/03/2026",
    notes: "Retorno em 15 dias"
  };

  it("builds a richer WhatsApp message", () => {
    const message = buildQuoteShareMessage(context);

    expect(message).toContain("Olá, Maria.");
    expect(message).toContain("Segue o orçamento #1032 da CoVet Centro.");
    expect(message).toContain("Pet: Luna");
    expect(message).toContain("Se quiser ajustar algo ou aprovar o orçamento");
    expect(message).toContain("WhatsApp: (11) 99999-1234");
  });

  it("builds a descriptive email subject", () => {
    expect(buildQuoteEmailSubject(context)).toBe("Orçamento #1032 | Luna | CoVet Centro");
  });

  it("escapes HTML in the email body", () => {
    const html = buildQuoteEmailHtml({
      ...context,
      notes: "<script>alert('x')</script>"
    });

    expect(html).toContain("Orçamento #1032");
    expect(html).toContain("&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert('x')</script>");
  });
});
