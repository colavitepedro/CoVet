import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { ACTIVE_CLINIC_COOKIE, type ActiveClinicOption, resolveActiveClinic } from "./active-clinic";
import { hasAnyPermission, hasPermission, normalizePermissionCodes } from "./permissions";
import { createSupabaseServerClient } from "./supabase/server";

type SupabaseRelation<T> = T | T[] | null;

interface MembershipRow {
  clinic_id: string;
  role_id: string;
  activated_at: string | null;
  clinics: SupabaseRelation<{ name: string | null; theme_id?: string | null }>;
  roles: SupabaseRelation<{ name: string | null }>;
}

interface RolePermissionRow {
  permissions: SupabaseRelation<{ code: string | null }>;
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) return null;
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return value;
}

export interface AppPageContext {
  userId: string;
  userEmail: string;
  activeMembership: ActiveClinicOption;
  memberships: ActiveClinicOption[];
  permissions: string[];
  hasPermission: (code: string) => boolean;
  hasAnyPermission: (codes: readonly string[]) => boolean;
}

export async function getAppPageContext(): Promise<AppPageContext> {
  const supabase = createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const membershipsResult = await supabase
    .from("clinic_memberships")
    .select("clinic_id, role_id, activated_at, clinics(name, theme_id), roles(name)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("activated_at", { ascending: false });

  const membershipRows = (membershipsResult.data ?? []) as MembershipRow[];
  const memberships = membershipRows.map((membership) => ({
    clinicId: membership.clinic_id,
    roleId: membership.role_id,
    activatedAt: membership.activated_at,
    clinicName: firstRelationItem(membership.clinics)?.name ?? "Clínica sem nome",
    roleName: firstRelationItem(membership.roles)?.name ?? "Usuário",
    themeId: firstRelationItem(membership.clinics)?.theme_id ?? "oceano"
  }));

  if (memberships.length === 0) {
    redirect("/aguardando-aprovacao");
  }

  const cookieStore = cookies();
  const activeMembership = resolveActiveClinic(
    memberships,
    cookieStore.get(ACTIVE_CLINIC_COOKIE)?.value ?? null
  );

  if (!activeMembership) {
    redirect("/aguardando-aprovacao");
  }

  const rolePermissionsResult = await supabase
    .from("role_permissions")
    .select("permissions(code)")
    .eq("role_id", activeMembership.roleId);

  const permissions = normalizePermissionCodes(
    (rolePermissionsResult.data ?? []).map((row) => {
      const permission = firstRelationItem((row as RolePermissionRow).permissions);
      return permission?.code ?? null;
    })
  );

  return {
    userId: user.id,
    userEmail: user.email ?? "usuario@covet.local",
    activeMembership,
    memberships,
    permissions,
    hasPermission: (code: string) => hasPermission(permissions, code),
    hasAnyPermission: (codes: readonly string[]) => hasAnyPermission(permissions, codes)
  };
}

export async function requireAppPageContext(requiredPermissions?: readonly string[]) {
  const context = await getAppPageContext();

  if (
    requiredPermissions &&
    requiredPermissions.length > 0 &&
    !context.hasAnyPermission(requiredPermissions)
  ) {
    redirect("/dashboard");
  }

  return context;
}
