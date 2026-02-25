import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { UsersAdminPanel } from "./users-admin-panel";

type SupabaseRelation<T> = T | T[] | null;

interface MembershipRow {
  clinic_id: string;
  clinics: SupabaseRelation<{ name: string | null }>;
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) return null;
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return value;
}

export default async function ConfiguracoesPage() {
  const supabase = createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: membershipData } = await supabase
    .from("clinic_memberships")
    .select("clinic_id, clinics(name)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("activated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const membership = membershipData as MembershipRow | null;

  if (!membership?.clinic_id) {
    redirect("/aguardando-aprovacao");
  }

  const { data: canManageUsers } = await supabase.rpc("has_permission", {
    p_clinic_id: membership.clinic_id,
    p_permission_code: "users.manage"
  });

  if (!canManageUsers) {
    redirect("/dashboard");
  }

  const clinicName = firstRelationItem(membership.clinics)?.name ?? "cl\u00ednica";

  return (
    <UsersAdminPanel
      clinicId={membership.clinic_id}
      clinicName={clinicName}
      currentUserId={user.id}
    />
  );
}
