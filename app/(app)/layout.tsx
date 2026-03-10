import { AppShell } from "@/components/layout/app-shell";
import { getAppPageContext } from "@/lib/app-context";

export default async function AuthenticatedLayout({
  children
}: {
  children: React.ReactNode;
}) {
  const context = await getAppPageContext();

  return (
    <AppShell
      clinicName={context.activeMembership.clinicName}
      userEmail={context.userEmail}
      userDisplayName={context.userDisplayName}
      permissions={context.permissions}
      roleName={context.activeMembership.roleName}
      initialThemeId={context.activeMembership.themeId}
      memberships={context.memberships}
      activeClinicId={context.activeMembership.clinicId}
    >
      {children}
    </AppShell>
  );
}
