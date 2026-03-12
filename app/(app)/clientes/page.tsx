import { requireAppPageContext } from "@/lib/app-context";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ClientesPanel } from "./clientes-panel";

interface ClientesPageProps {
  searchParams?: {
    q?: string;
    status?: string;
    page?: string;
  };
}

type CustomerStatusFilter = "todos" | "ativos" | "inativos";

interface LoyaltyRuleRow {
  id: string;
  name: string;
  is_active: boolean;
  is_default: boolean;
}

const PAGE_SIZE = 50;

function normalizeSearchTerm(value: string | undefined) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeStatusFilter(value: string | undefined): CustomerStatusFilter {
  if (value === "ativos" || value === "inativos") {
    return value;
  }

  return "todos";
}

function normalizePage(value: string | undefined) {
  const parsed = Number.parseInt(value ?? "", 10);

  if (!Number.isFinite(parsed) || parsed < 1) {
    return 1;
  }

  return parsed;
}

export default async function ClientesPage({ searchParams }: ClientesPageProps) {
  const context = await requireAppPageContext(["customers.read", "customers.write"]);
  const supabase = createSupabaseServerClient();
  const clinicId = context.activeMembership.clinicId;
  const canManageLoyalty = context.hasPermission("loyalty.manage");
  const canWriteCustomers = context.hasPermission("customers.write");
  const searchTerm = normalizeSearchTerm(searchParams?.q);
  const statusFilter = normalizeStatusFilter(searchParams?.status);
  const page = normalizePage(searchParams?.page);
  const rangeFrom = (page - 1) * PAGE_SIZE;
  const rangeTo = rangeFrom + PAGE_SIZE - 1;
  const normalizedSearch = searchTerm.replace(/[,%()]/g, " ").trim();
  const ilike = normalizedSearch.length > 0 ? `%${normalizedSearch}%` : null;

  const customersQuery = supabase
    .from("customers")
    .select(
      "id, full_name, document, email, phone, notes, loyalty_rule_id, is_active, created_at, deleted_at",
      { count: "exact" }
    )
    .eq("clinic_id", clinicId)
    .order("created_at", { ascending: false })
    .range(rangeFrom, rangeTo);

  if (statusFilter === "ativos") {
    customersQuery.eq("is_active", true);
  } else if (statusFilter === "inativos") {
    customersQuery.eq("is_active", false);
  }

  if (ilike) {
    customersQuery.or(
      `full_name.ilike.${ilike},document.ilike.${ilike},email.ilike.${ilike},phone.ilike.${ilike}`
    );
  }

  const [customersResult, loyaltyRulesResult, totalCountResult, activeCountResult, inactiveCountResult] =
    await Promise.all([
      customersQuery,
      canManageLoyalty
        ? supabase
            .from("loyalty_rules")
            .select("id, name, is_active, is_default")
            .eq("clinic_id", clinicId)
            .order("is_default", { ascending: false })
            .order("name", { ascending: true })
        : Promise.resolve({ data: [] as Array<Record<string, unknown>>, error: null }),
      supabase.from("customers").select("id", { count: "exact", head: true }).eq("clinic_id", clinicId),
      supabase
        .from("customers")
        .select("id", { count: "exact", head: true })
        .eq("clinic_id", clinicId)
        .eq("is_active", true),
      supabase
        .from("customers")
        .select("id", { count: "exact", head: true })
        .eq("clinic_id", clinicId)
        .eq("is_active", false)
    ]);

  const filteredTotal = customersResult.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(filteredTotal / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  return (
    <ClientesPanel
      clinicId={clinicId}
      clinicName={context.activeMembership.clinicName}
      currentUserId={context.userId}
      canManageLoyalty={canManageLoyalty}
      canWriteCustomers={canWriteCustomers}
      initialCustomers={customersResult.error ? [] : customersResult.data ?? []}
      initialLoyaltyRules={
        loyaltyRulesResult.error ? [] : ((loyaltyRulesResult.data ?? []) as LoyaltyRuleRow[])
      }
      initialSearchTerm={searchTerm}
      initialStatusFilter={statusFilter}
      initialPage={currentPage}
      totalPages={totalPages}
      filteredTotal={filteredTotal}
      summary={{
        totalCustomers: totalCountResult.count ?? 0,
        activeCustomers: activeCountResult.count ?? 0,
        inactiveCustomers: inactiveCountResult.count ?? 0
      }}
    />
  );
}
