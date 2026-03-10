import { requireAppPageContext } from "@/lib/app-context";
import { AccessControlPanel } from "./access-control-panel";
import { UsersAdminPanel } from "./users-admin-panel";

export default async function ConfiguracoesPage() {
  const context = await requireAppPageContext(["users.manage", "clinic.manage"]);

  return (
    <>
      <UsersAdminPanel
        clinicId={context.activeMembership.clinicId}
        clinicName={context.activeMembership.clinicName}
        initialThemeId={context.activeMembership.themeId}
        currentUserId={context.userId}
        permissions={context.permissions}
        canManageUsers={context.hasPermission("users.manage")}
        canManageClinic={context.hasPermission("clinic.manage")}
      />
      {context.hasPermission("users.manage") ? (
        <AccessControlPanel
          clinicId={context.activeMembership.clinicId}
          currentUserId={context.userId}
          permissions={context.permissions}
        />
      ) : null}
    </>
  );
}
