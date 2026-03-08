function normalizeOptionalValue(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

export interface QuoteShareMessageContext {
  clinicName: string;
  clinicEmail?: string | null;
  clinicPhone?: string | null;
  clinicWhatsappPhone?: string | null;
  customerName: string;
  petName: string;
  quoteLabel: string;
  totalLabel: string;
  validityLabel: string;
  notes?: string | null;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildContactLines(context: QuoteShareMessageContext) {
  const lines: string[] = [];

  const whatsapp = normalizeOptionalValue(context.clinicWhatsappPhone);
  const phone = normalizeOptionalValue(context.clinicPhone);
  const email = normalizeOptionalValue(context.clinicEmail);

  if (whatsapp) {
    lines.push(`WhatsApp: ${whatsapp}`);
  }

  if (phone && phone !== whatsapp) {
    lines.push(`Telefone: ${phone}`);
  }

  if (email) {
    lines.push(`E-mail: ${email}`);
  }

  return lines;
}

export function buildQuoteShareMessage(context: QuoteShareMessageContext) {
  const customerName = normalizeOptionalValue(context.customerName) ?? "cliente";
  const petName = normalizeOptionalValue(context.petName) ?? "não informado";
  const notes = normalizeOptionalValue(context.notes);
  const contactLines = buildContactLines(context);

  const lines = [
    `Olá, ${customerName}.`,
    "",
    `Segue o orçamento ${context.quoteLabel} da ${context.clinicName}.`,
    `Pet: ${petName}`,
    `Total: ${context.totalLabel}`,
    `Validade: ${context.validityLabel}`,
    notes ? `Observações: ${notes}` : null,
    "",
    "Se quiser ajustar algo ou aprovar o orçamento, responda esta mensagem.",
    contactLines.length > 0 ? "" : null,
    ...contactLines,
    "",
    "Atenciosamente,",
    context.clinicName
  ].filter((line): line is string => line !== null);

  return lines.join("\n");
}

export function buildQuoteEmailSubject(context: QuoteShareMessageContext) {
  const petName = normalizeOptionalValue(context.petName);
  if (petName) {
    return `Orçamento ${context.quoteLabel} | ${petName} | ${context.clinicName}`;
  }

  return `Orçamento ${context.quoteLabel} | ${context.clinicName}`;
}

export function buildQuoteEmailHtml(context: QuoteShareMessageContext) {
  const notes = normalizeOptionalValue(context.notes);
  const contactLines = buildContactLines(context);
  const customerName = escapeHtml(normalizeOptionalValue(context.customerName) ?? "cliente");
  const petName = escapeHtml(normalizeOptionalValue(context.petName) ?? "não informado");

  const contactHtml =
    contactLines.length > 0
      ? `
        <div style="margin-top:20px;padding-top:16px;border-top:1px solid #d6e1f0;">
          <p style="margin:0 0 10px;font-size:12px;line-height:1.6;color:#51627b;font-weight:600;">Canais de contato</p>
          ${contactLines
            .map(
              (line) =>
                `<p style="margin:0 0 6px;font-size:13px;line-height:1.5;color:#20334d;">${escapeHtml(line)}</p>`
            )
            .join("")}
        </div>
      `
      : "";

  const notesHtml = notes
    ? `
        <div style="margin-top:20px;padding:16px 18px;border-radius:14px;background:#f7fbff;border:1px solid #d6e1f0;">
          <p style="margin:0 0 8px;font-size:12px;line-height:1.6;color:#51627b;font-weight:600;">Observações</p>
          <p style="margin:0;font-size:13px;line-height:1.6;color:#20334d;">${escapeHtml(notes)}</p>
        </div>
      `
    : "";

  return `
    <div style="margin:0;padding:24px;background:#eef5ff;font-family:Arial,sans-serif;color:#10263f;">
      <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #d6e1f0;">
        <div style="padding:28px 32px;background:linear-gradient(135deg,#0f4f9f,#2563c9);color:#ffffff;">
          <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85;">CoVet</p>
          <h1 style="margin:0;font-size:24px;line-height:1.2;">Orçamento ${escapeHtml(context.quoteLabel)}</h1>
          <p style="margin:10px 0 0;font-size:14px;line-height:1.6;opacity:0.92;">${escapeHtml(context.clinicName)}</p>
        </div>
        <div style="padding:28px 32px;">
          <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#20334d;">Olá, ${customerName}.</p>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.7;color:#20334d;">
            Segue o seu orçamento com os dados principais já organizados para conferência.
          </p>
          <div style="display:grid;gap:12px;">
            <div style="padding:16px 18px;border-radius:14px;background:#f7fbff;border:1px solid #d6e1f0;">
              <p style="margin:0 0 6px;font-size:12px;line-height:1.6;color:#51627b;font-weight:600;">Pet</p>
              <p style="margin:0;font-size:16px;line-height:1.5;color:#10263f;font-weight:700;">${petName}</p>
            </div>
            <div style="padding:16px 18px;border-radius:14px;background:#f7fbff;border:1px solid #d6e1f0;">
              <p style="margin:0 0 6px;font-size:12px;line-height:1.6;color:#51627b;font-weight:600;">Valor total</p>
              <p style="margin:0;font-size:20px;line-height:1.4;color:#0f4f9f;font-weight:700;">${escapeHtml(context.totalLabel)}</p>
            </div>
            <div style="padding:16px 18px;border-radius:14px;background:#f7fbff;border:1px solid #d6e1f0;">
              <p style="margin:0 0 6px;font-size:12px;line-height:1.6;color:#51627b;font-weight:600;">Validade</p>
              <p style="margin:0;font-size:15px;line-height:1.5;color:#10263f;font-weight:600;">${escapeHtml(context.validityLabel)}</p>
            </div>
          </div>
          ${notesHtml}
          <p style="margin:20px 0 0;font-size:14px;line-height:1.7;color:#20334d;">
            Se quiser ajustar algo ou aprovar o orçamento, responda este e-mail.
          </p>
          ${contactHtml}
        </div>
      </div>
    </div>
  `.trim();
}
