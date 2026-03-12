import { type AppPageContext, getOptionalAppPageContext } from "@/lib/app-context";

export type RequestAppContext = Pick<
  AppPageContext,
  "userId" | "userEmail" | "activeMembership" | "memberships" | "permissions" | "hasPermission" | "hasAnyPermission"
>;

export async function getRequestAppContext(): Promise<RequestAppContext | null> {
  const context = await getOptionalAppPageContext();
  return context;
}
