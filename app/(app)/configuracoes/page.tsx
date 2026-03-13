import { requireAppPageContext } from "@/lib/app-context";
import { DeferredAccessControlPanel } from "./deferred-access-control-panel";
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
        <DeferredAccessControlPanel
          clinicId={context.activeMembership.clinicId}
          currentUserId={context.userId}
          permissions={context.permissions}
        />
      ) : null}
    </>
  );
}
