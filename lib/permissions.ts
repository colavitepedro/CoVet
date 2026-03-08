export interface PermissionDefinition {
  code: string;
  label: string;
  description: string;
  group: string;
}

export interface PermissionOverrideEntry {
  code: string | null | undefined;
  enabled: boolean | null | undefined;
}

export const permissionDefinitions: PermissionDefinition[] = [
  {
    code: "clinic.manage",
    label: "Gestão da clínica",
    description: "Editar identidade, contatos, horários e parâmetros comerciais da clínica.",
    group: "Administração"
  },
  {
    code: "users.manage",
    label: "Gestão de usuários",
    description: "Convidar, aprovar, revogar e revisar acessos.",
    group: "Administração"
  },
  {
    code: "catalog.manage",
    label: "Gestão de catálogo",
    description: "Editar produtos, serviços e preços.",
    group: "Cadastros"
  },
  {
    code: "packages.manage",
    label: "Gestão de pacotes",
    description: "Montar pacotes e administrar itens relacionados.",
    group: "Cadastros"
  },
  {
    code: "agenda.read",
    label: "Visualizar agenda",
    description: "Consultar agendamentos e agendas operacionais.",
    group: "Operação"
  },
  {
    code: "agenda.write",
    label: "Editar agenda",
    description: "Criar, remarcar e ajustar agendamentos.",
    group: "Operação"
  },
  {
    code: "appointments.cancel",
    label: "Cancelar agendamentos",
    description: "Cancelar agendamentos com motivo obrigatório.",
    group: "Operação"
  },
  {
    code: "customers.read",
    label: "Visualizar clientes",
    description: "Consultar o cadastro de tutores e clientes.",
    group: "Cadastros"
  },
  {
    code: "customers.write",
    label: "Editar clientes",
    description: "Criar e atualizar registros de clientes.",
    group: "Cadastros"
  },
  {
    code: "pets.read",
    label: "Visualizar pets",
    description: "Consultar cadastro e histórico resumido de pets.",
    group: "Cadastros"
  },
  {
    code: "pets.write",
    label: "Editar pets",
    description: "Criar e atualizar registros de pets.",
    group: "Cadastros"
  },
  {
    code: "quotes.read",
    label: "Visualizar orçamentos",
    description: "Consultar pipeline e detalhes comerciais.",
    group: "Financeiro"
  },
  {
    code: "quotes.write",
    label: "Editar orçamentos",
    description: "Criar rascunhos e editar orçamentos.",
    group: "Financeiro"
  },
  {
    code: "quotes.convert",
    label: "Converter orçamentos",
    description: "Aprovar e converter propostas em venda ou execução.",
    group: "Financeiro"
  },
  {
    code: "vaccines.read",
    label: "Visualizar vacinas",
    description: "Consultar registros de vacinação.",
    group: "Operação"
  },
  {
    code: "vaccines.write",
    label: "Editar vacinas",
    description: "Registrar e atualizar aplicações de vacinas.",
    group: "Operação"
  },
  {
    code: "exams.read",
    label: "Visualizar exames",
    description: "Consultar pedidos e resultados de exames.",
    group: "Operação"
  },
  {
    code: "exams.write",
    label: "Editar exames",
    description: "Criar e atualizar pedidos de exame.",
    group: "Operação"
  },
  {
    code: "stock.read",
    label: "Visualizar estoque",
    description: "Consultar posição de estoque e histórico de movimentações.",
    group: "Estoque"
  },
  {
    code: "stock.manage",
    label: "Gerir estoque",
    description: "Registrar entradas, saídas e ajustes de estoque.",
    group: "Estoque"
  },
  {
    code: "reports.read",
    label: "Visualizar relatórios",
    description: "Consultar relatórios e indicadores consolidados.",
    group: "Gestão"
  },
  {
    code: "audit.read",
    label: "Visualizar auditoria",
    description: "Consultar trilha de auditoria e eventos sensíveis.",
    group: "Gestão"
  },
  {
    code: "loyalty.manage",
    label: "Gestão de fidelidade",
    description: "Configurar regras, recompensas e parâmetros da fidelidade.",
    group: "Relacionamento"
  },
  {
    code: "loyalty.use",
    label: "Usar fidelidade",
    description: "Aplicar e resgatar pontos em clientes e orçamentos.",
    group: "Relacionamento"
  },
  {
    code: "finance.read",
    label: "Visualizar financeiro",
    description: "Consultar dados financeiros e de caixa.",
    group: "Financeiro"
  }
];

export function normalizePermissionCodes(values: Array<string | null | undefined>) {
  return Array.from(
    new Set(
      values
        .map((value) => value?.trim())
        .filter((value): value is string => Boolean(value))
    )
  );
}

export function resolveEffectivePermissionCodes(
  baseCodes: Array<string | null | undefined>,
  overrides: PermissionOverrideEntry[]
) {
  const effectiveCodes = new Set(normalizePermissionCodes(baseCodes));

  for (const override of overrides) {
    const code = override.code?.trim();
    if (!code) {
      continue;
    }

    if (override.enabled) {
      effectiveCodes.add(code);
      continue;
    }

    effectiveCodes.delete(code);
  }

  return Array.from(effectiveCodes);
}

export function resolvePermissionEnabled(baseEnabled: boolean, overrideEnabled?: boolean | null) {
  if (typeof overrideEnabled === "boolean") {
    return overrideEnabled;
  }

  return baseEnabled;
}

export function hasPermission(permissions: readonly string[], code: string) {
  return permissions.includes(code);
}

export function hasAnyPermission(permissions: readonly string[], codes: readonly string[]) {
  return codes.some((code) => permissions.includes(code));
}

export function groupPermissionDefinitions(
  definitions: PermissionDefinition[] = permissionDefinitions
) {
  const grouped = new Map<string, PermissionDefinition[]>();

  for (const definition of definitions) {
    const current = grouped.get(definition.group) ?? [];
    current.push(definition);
    grouped.set(definition.group, current);
  }

  return Array.from(grouped.entries()).map(([group, items]) => ({
    group,
    items
  }));
}
