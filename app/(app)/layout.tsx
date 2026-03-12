import { AppShell } from "@/components/layout/app-shell";
import { ThemeScript } from "@/components/theme/theme-script";
import { getAppPageContext } from "@/lib/app-context";

export default async function AuthenticatedLayout({
  children
}: {
  children: React.ReactNode;
}) {
  const context = await getAppPageContext();

  return (
    <>
      <ThemeScript
        scriptId="covet-theme-app"
        themeId={context.activeMembership.themeId}
      />
      <AppShell
        clinicName={context.activeMembership.clinicName}
        userEmail={context.userEmail}
        userDisplayName={context.userDisplayName}
        permissions={context.permissions}
        roleName={context.activeMembership.roleName}
        memberships={context.memberships}
        activeClinicId={context.activeMembership.clinicId}
      >
        {children}
      </AppShell>
    </>
  );
}
