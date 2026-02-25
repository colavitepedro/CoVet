import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type SupabaseRelation<T> = T | T[] | null;

interface MembershipRow {
  clinic_id: string;
  role_id: string;
  clinics: SupabaseRelation<{ name: string | null }>;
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

export default async function AuthenticatedLayout({
  children
}: {
  children: React.ReactNode;
}) {
  const supabase = createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: membershipData } = await supabase
    .from("clinic_memberships")
    .select("clinic_id, role_id, clinics(name), roles(name)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("activated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const membership = membershipData as MembershipRow | null;

  if (!membership?.clinic_id) {
    redirect("/aguardando-aprovacao");
  }

  const { data: rolePermissions } = await supabase
    .from("role_permissions")
    .select("permissions(code)")
    .eq("role_id", membership.role_id);

  const permissionCodes = Array.from(
    new Set(
      (rolePermissions ?? [])
        .map((row) => {
          const permission = firstRelationItem(
            (row as RolePermissionRow).permissions
          );
          return permission?.code ?? null;
        })
        .filter((value): value is string => Boolean(value))
    )
  );

  const clinicName =
    firstRelationItem(membership.clinics)?.name ?? "Cl\u00ednica sem nome";
  const roleName = firstRelationItem(membership.roles)?.name ?? "Usu\u00e1rio";

  return (
    <AppShell
      clinicName={clinicName}
      userEmail={user.email ?? "usuario@covet.local"}
      permissions={permissionCodes}
      roleName={roleName}
    >
      {children}
    </AppShell>
  );
}
