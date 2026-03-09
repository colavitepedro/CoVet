import {
  loyaltyRuleAssignmentLabel,
  loyaltyRuleAssignmentSource,
  loyaltyRulePlaceholderLabel,
  resolveEffectiveLoyaltyRule,
  type LoyaltyRuleOption
} from "@/lib/loyalty";
import { describe, expect, it } from "vitest";

const rules: LoyaltyRuleOption[] = [
  {
    id: "default",
    name: "Regra padrão",
    is_active: true,
    is_default: true
  },
  {
    id: "vip",
    name: "VIP",
    is_active: true,
    is_default: false
  },
  {
    id: "legacy",
    name: "Legada",
    is_active: false,
    is_default: false
  }
];

describe("loyalty helpers", () => {
  it("uses the customer rule when it is active", () => {
    expect(resolveEffectiveLoyaltyRule("vip", rules)?.name).toBe("VIP");
    expect(loyaltyRuleAssignmentLabel("vip", rules)).toBe("VIP");
    expect(loyaltyRuleAssignmentSource("vip", rules)).toBe("direct");
  });

  it("falls back to the clinic default when the customer has no assigned rule", () => {
    expect(resolveEffectiveLoyaltyRule(null, rules)?.name).toBe("Regra padrão");
    expect(loyaltyRuleAssignmentLabel(null, rules)).toBe("Regra padrão (padrão)");
    expect(loyaltyRuleAssignmentSource(null, rules)).toBe("default");
  });

  it("falls back to the clinic default when the assigned rule is inactive", () => {
    expect(resolveEffectiveLoyaltyRule("legacy", rules)?.name).toBe("Regra padrão");
    expect(loyaltyRuleAssignmentLabel("legacy", rules)).toBe("Regra padrão (padrão)");
    expect(loyaltyRuleAssignmentSource("legacy", rules)).toBe("default");
  });

  it("builds a placeholder with the current default rule name", () => {
    expect(loyaltyRulePlaceholderLabel(rules)).toBe(
      "Usar regra padrão da clínica (Regra padrão)"
    );
  });
});
