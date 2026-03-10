import { describe, expect, it } from "vitest";
import { resolveNotificationSenderConfig } from "@/lib/notifications/clinic-sender";

describe("resolveNotificationSenderConfig", () => {
  it("prefers the clinic email when mode is clinic", () => {
    expect(
      resolveNotificationSenderConfig({
        name: "CoVet Centro",
        email: "contato@covet.com",
        notification_sender_mode: "clinic",
        notification_sender_email: "financeiro@covet.com",
        notification_sender_name: "Financeiro CoVet"
      })
    ).toEqual({
      fromEmail: "contato@covet.com",
      fromName: "Financeiro CoVet",
      replyTo: "contato@covet.com"
    });
  });

  it("uses the custom sender when configured", () => {
    expect(
      resolveNotificationSenderConfig({
        name: "CoVet Centro",
        email: "contato@covet.com",
        notification_sender_mode: "custom",
        notification_sender_email: "orcamentos@covet.com",
        notification_sender_name: "Orçamentos CoVet",
        notification_reply_to_email: "atendimento@covet.com"
      })
    ).toEqual({
      fromEmail: "orcamentos@covet.com",
      fromName: "Orçamentos CoVet",
      replyTo: "atendimento@covet.com"
    });
  });
});
