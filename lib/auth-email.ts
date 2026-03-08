function normalizeOptionalValue(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface InvitationEmailContext {
  clinicName: string;
  roleName: string;
  inviteLink: string;
  invitedEmail: string;
  expiresLabel: string;
}

export interface PasswordResetEmailContext {
  clinicName?: string | null;
  resetLink: string;
  requestedEmail: string;
}

export function buildInvitationEmailSubject(context: InvitationEmailContext) {
  return `Convite de acesso | ${context.clinicName}`;
}

export function buildInvitationEmailHtml(context: InvitationEmailContext) {
  const clinicName = escapeHtml(context.clinicName);
  const roleName = escapeHtml(context.roleName);
  const invitedEmail = escapeHtml(context.invitedEmail);
  const expiresLabel = escapeHtml(context.expiresLabel);
  const inviteLink = escapeHtml(context.inviteLink);

  return `
    <div style="margin:0;padding:24px;background:#eef5ff;font-family:Arial,sans-serif;color:#10263f;">
      <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #d6e1f0;">
        <div style="padding:28px 32px;background:linear-gradient(135deg,#0f4f9f,#2563c9);color:#ffffff;">
          <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85;">CoVet</p>
          <h1 style="margin:0;font-size:24px;line-height:1.2;">Convite de acesso</h1>
          <p style="margin:10px 0 0;font-size:14px;line-height:1.6;opacity:0.92;">${clinicName}</p>
        </div>
        <div style="padding:28px 32px;">
          <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#20334d;">
            O e-mail <strong>${invitedEmail}</strong> foi convidado para acessar a clínica <strong>${clinicName}</strong>.
          </p>
          <div style="display:grid;gap:12px;">
            <div style="padding:16px 18px;border-radius:14px;background:#f7fbff;border:1px solid #d6e1f0;">
              <p style="margin:0 0 6px;font-size:12px;line-height:1.6;color:#51627b;font-weight:600;">Papel inicial</p>
              <p style="margin:0;font-size:16px;line-height:1.5;color:#10263f;font-weight:700;">${roleName}</p>
            </div>
            <div style="padding:16px 18px;border-radius:14px;background:#f7fbff;border:1px solid #d6e1f0;">
              <p style="margin:0 0 6px;font-size:12px;line-height:1.6;color:#51627b;font-weight:600;">Expira em</p>
              <p style="margin:0;font-size:15px;line-height:1.5;color:#10263f;font-weight:600;">${expiresLabel}</p>
            </div>
          </div>
          <p style="margin:20px 0 16px;font-size:14px;line-height:1.7;color:#20334d;">
            Use o botão abaixo para criar sua senha ou entrar com a mesma conta e ativar o acesso.
          </p>
          <a
            href="${inviteLink}"
            style="display:inline-block;padding:12px 20px;border-radius:12px;background:#0f4f9f;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;"
          >
            Aceitar convite
          </a>
          <p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:#51627b;">
            Se o botão não abrir, copie este link no navegador:
          </p>
          <p style="margin:8px 0 0;font-size:13px;line-height:1.6;color:#0f4f9f;word-break:break-all;">${inviteLink}</p>
        </div>
      </div>
    </div>
  `.trim();
}

export function buildInvitationEmailText(context: InvitationEmailContext) {
  return [
    `Convite de acesso | ${context.clinicName}`,
    "",
    `E-mail convidado: ${context.invitedEmail}`,
    `Papel inicial: ${context.roleName}`,
    `Expira em: ${context.expiresLabel}`,
    "",
    "Abra o link abaixo para aceitar o convite:",
    context.inviteLink
  ].join("\n");
}

export function buildPasswordResetEmailSubject(context: PasswordResetEmailContext) {
  const clinicName = normalizeOptionalValue(context.clinicName);
  return clinicName ? `Redefinição de senha | ${clinicName}` : "Redefinição de senha | CoVet";
}

export function buildPasswordResetEmailHtml(context: PasswordResetEmailContext) {
  const clinicName = escapeHtml(normalizeOptionalValue(context.clinicName) ?? "CoVet");
  const resetLink = escapeHtml(context.resetLink);
  const requestedEmail = escapeHtml(context.requestedEmail);

  return `
    <div style="margin:0;padding:24px;background:#eef5ff;font-family:Arial,sans-serif;color:#10263f;">
      <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #d6e1f0;">
        <div style="padding:28px 32px;background:linear-gradient(135deg,#0f4f9f,#2563c9);color:#ffffff;">
          <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85;">CoVet</p>
          <h1 style="margin:0;font-size:24px;line-height:1.2;">Redefinição de senha</h1>
          <p style="margin:10px 0 0;font-size:14px;line-height:1.6;opacity:0.92;">${clinicName}</p>
        </div>
        <div style="padding:28px 32px;">
          <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#20334d;">
            Recebemos um pedido para redefinir a senha da conta <strong>${requestedEmail}</strong>.
          </p>
          <p style="margin:0 0 18px;font-size:14px;line-height:1.7;color:#20334d;">
            Se foi você, clique no botão abaixo para criar uma nova senha. Se não reconhece esta solicitação, ignore este e-mail.
          </p>
          <a
            href="${resetLink}"
            style="display:inline-block;padding:12px 20px;border-radius:12px;background:#0f4f9f;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;"
          >
            Redefinir senha
          </a>
          <p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:#51627b;">
            Se o botão não abrir, copie este link no navegador:
          </p>
          <p style="margin:8px 0 0;font-size:13px;line-height:1.6;color:#0f4f9f;word-break:break-all;">${resetLink}</p>
        </div>
      </div>
    </div>
  `.trim();
}

export function buildPasswordResetEmailText(context: PasswordResetEmailContext) {
  const clinicName = normalizeOptionalValue(context.clinicName) ?? "CoVet";

  return [
    `Redefinição de senha | ${clinicName}`,
    "",
    `Conta: ${context.requestedEmail}`,
    "",
    "Abra o link abaixo para redefinir sua senha:",
    context.resetLink
  ].join("\n");
}
