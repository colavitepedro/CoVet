import { describe, expect, it } from "vitest";
import {
  createClinicUserDirectoryMap,
  formatClinicUserEmail,
  formatClinicUserName,
  resolveClinicUserDisplayName
} from "@/lib/clinic-users";

describe("clinic-users", () => {
  it("prioriza o nome completo quando disponível", () => {
    expect(
      resolveClinicUserDisplayName({
        fullName: "Maria Clara",
        email: "maria@example.com"
      })
    ).toBe("Maria Clara");
  });

  it("deriva o nome a partir do e-mail quando não existe nome cadastrado", () => {
    expect(
      resolveClinicUserDisplayName({
        email: "joao.silva@example.com"
      })
    ).toBe("Joao Silva");
  });

  it("nunca usa UUID como fallback visual", () => {
    const userDirectory = createClinicUserDirectoryMap([]);

    expect(formatClinicUserName("550e8400-e29b-41d4-a716-446655440000", userDirectory)).toBe(
      "Usuário da clínica"
    );
    expect(formatClinicUserEmail("550e8400-e29b-41d4-a716-446655440000", userDirectory)).toBe(
      "Sem e-mail cadastrado"
    );
  });
});
