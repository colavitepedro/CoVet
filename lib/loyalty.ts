export interface LoyaltyRuleOption {
  id: string;
  name: string;
  is_active: boolean;
  is_default: boolean;
}

export function activeLoyaltyRules<T extends LoyaltyRuleOption>(rules: T[]) {
  return rules.filter((rule) => rule.is_active);
}

export function resolveEffectiveLoyaltyRule<T extends LoyaltyRuleOption>(
  assignedRuleId: string | null | undefined,
  rules: T[]
) {
  const activeRules = activeLoyaltyRules(rules);
  const assignedRule = assignedRuleId
    ? activeRules.find((rule) => rule.id === assignedRuleId) ?? null
    : null;

  if (assignedRule) {
    return assignedRule;
  }

  return activeRules.find((rule) => rule.is_default) ?? null;
}

export function loyaltyRuleAssignmentLabel<T extends LoyaltyRuleOption>(
  assignedRuleId: string | null | undefined,
  rules: T[]
) {
  const activeRule = resolveEffectiveLoyaltyRule(assignedRuleId, rules);

  if (!activeRule) {
    return "Sem regra ativa";
  }

  return assignedRuleId && activeRule.id === assignedRuleId
    ? activeRule.name
    : `${activeRule.name} (padrão)`;
}

export function loyaltyRuleAssignmentSource<T extends LoyaltyRuleOption>(
  assignedRuleId: string | null | undefined,
  rules: T[]
) {
  const activeRule = resolveEffectiveLoyaltyRule(assignedRuleId, rules);

  if (!activeRule) {
    return "none" as const;
  }

  return assignedRuleId && activeRule.id === assignedRuleId
    ? ("direct" as const)
    : ("default" as const);
}

export function loyaltyRulePlaceholderLabel<T extends LoyaltyRuleOption>(rules: T[]) {
  const defaultRule = activeLoyaltyRules(rules).find((rule) => rule.is_default) ?? null;
  return defaultRule
    ? `Usar regra padrão da clínica (${defaultRule.name})`
    : "Usar regra padrão da clínica";
}
