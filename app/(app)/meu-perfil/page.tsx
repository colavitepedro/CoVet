import { requireAppPageContext } from "@/lib/app-context";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MeuPerfilPanel } from "./meu-perfil-panel";

function normalizeOptionalMetadataText(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : "";
}

export default async function MeuPerfilPage() {
  const context = await requireAppPageContext();
  const supabase = createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  const metadata = user?.user_metadata ?? {};

  return (
    <MeuPerfilPanel
      currentUserId={context.userId}
      userEmail={user?.email ?? context.userEmail}
      userDisplayName={
        normalizeOptionalMetadataText(metadata.full_name) ||
        normalizeOptionalMetadataText(metadata.name) ||
        normalizeOptionalMetadataText(metadata.display_name) ||
        context.userDisplayName
      }
      userPhone={normalizeOptionalMetadataText(metadata.phone)}
      roleName={context.activeMembership.roleName}
      activeClinicName={context.activeMembership.clinicName}
      memberships={context.memberships.map((membership) => ({
        clinicId: membership.clinicId,
        clinicName: membership.clinicName,
        roleName: membership.roleName,
        activatedAt: membership.activatedAt
      }))}
      createdAt={user?.created_at ?? null}
      lastSignInAt={user?.last_sign_in_at ?? null}
    />
  );
}
