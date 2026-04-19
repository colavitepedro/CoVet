import { afterEach, describe, expect, it, vi } from "vitest";
import { dispatchNotification } from "@/lib/notifications/providers";

describe("notification providers", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("fails push dispatch explicitly when Firebase credentials are missing", async () => {
    vi.stubEnv("FIREBASE_SERVICE_ACCOUNT_JSON", "");
    vi.stubEnv("FIREBASE_PROJECT_ID", "");
    vi.stubEnv("FIREBASE_CLIENT_EMAIL", "");
    vi.stubEnv("FIREBASE_PRIVATE_KEY", "");

    await expect(
      dispatchNotification({
        id: "job-1",
        channel: "push",
        recipient: "fcm-token",
        subject: "Agenda",
        body: "Novo atendimento",
        payload: { route: "/agenda" }
      })
    ).resolves.toMatchObject({
      provider: "firebase-cloud-messaging",
      status: "failed",
      error: "Credenciais de push Firebase não configuradas."
    });
  });
});
