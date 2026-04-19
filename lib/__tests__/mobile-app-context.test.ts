import { describe, expect, it } from "vitest";
import { getBearerToken, resolveRequestedClinicId, serializeMobileAppContext } from "@/lib/mobile-app-context";

describe("mobile app context helpers", () => {
  it("extracts bearer tokens from Authorization headers", () => {
    expect(getBearerToken(new Request("https://covet.test", {
      headers: { authorization: "Bearer access-token-123" }
    }))).toBe("access-token-123");

    expect(getBearerToken(new Request("https://covet.test", {
      headers: { authorization: "Basic abc" }
    }))).toBeNull();
  });

  it("resolves requested clinic from body, header, or query string", () => {
    expect(
      resolveRequestedClinicId(
        new Request("https://covet.test/api/mobile/context?clinicId=query-clinic", {
          headers: { "x-covet-clinic-id": "header-clinic" }
        }),
        "body-clinic"
      )
    ).toBe("body-clinic");

    expect(
      resolveRequestedClinicId(
        new Request("https://covet.test/api/mobile/context?clinicId=query-clinic", {
          headers: { "x-covet-clinic-id": "header-clinic" }
        })
      )
    ).toBe("header-clinic");
  });

  it("serializes mobile context without leaking access tokens or helper functions", () => {
    const serialized = serializeMobileAppContext({
      userId: "user-1",
      userEmail: "user@covet.test",
      userDisplayName: "User Covet",
      accessToken: "secret-token",
      activeMembership: {
        clinicId: "clinic-1",
        clinicName: "CoVet Centro",
        roleId: "role-1",
        roleCode: "ADMIN",
        roleName: "Administrador",
        themeId: "oceano",
        activatedAt: null
      },
      memberships: [],
      permissions: ["clinic.manage"],
      hasPermission: () => true,
      hasAnyPermission: () => true
    });

    expect(serialized).toEqual({
      user: {
        id: "user-1",
        email: "user@covet.test",
        displayName: "User Covet"
      },
      activeMembership: {
        clinicId: "clinic-1",
        clinicName: "CoVet Centro",
        roleId: "role-1",
        roleCode: "ADMIN",
        roleName: "Administrador",
        themeId: "oceano",
        activatedAt: null
      },
      memberships: [],
      permissions: ["clinic.manage"]
    });
  });
});
