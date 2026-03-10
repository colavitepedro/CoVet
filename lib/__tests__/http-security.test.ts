import { describe, expect, it } from "vitest";
import { buildSecurityHeaders, resolveRequestId } from "@/lib/security/http";

describe("http security helpers", () => {
  it("mantem request id valido enviado pelo cliente", () => {
    const id = "trace-20260304-abc12345";
    expect(resolveRequestId(id)).toBe(id);
  });

  it("gera request id quando valor recebido e invalido", () => {
    const id = resolveRequestId("***");
    expect(id).toMatch(/^[a-z0-9._:-]{8,128}$/i);
  });

  it("monta headers obrigatorios de seguranca", () => {
    const requestId = "trace-id-001";
    const headers = buildSecurityHeaders(requestId);

    expect(headers["x-request-id"]).toBe(requestId);
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  });
});
