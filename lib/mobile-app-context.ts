import { createClient } from "@supabase/supabase-js";
import { type ActiveClinicOption, resolveActiveClinic } from "@/lib/active-clinic";
import {
  hasAnyPermission,
  hasPermission,
  normalizePermissionCodes,
  resolveEffectivePermissionCodes
} from "@/lib/permissions";
import { getRoleDisplayName } from "@/lib/roles";
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/supabase/env";
import { isMissingRelationError } from "@/lib/supabase-errors";

type SupabaseRelation<T> = T | T[] | null;

interface MembershipRow {
  clinic_id: string;
  role_id: string;
  activated_at: string | null;
  clinics: SupabaseRelation<{ name: string | null; theme_id?: string | null }>;
  roles: SupabaseRelation<{ name: string | null; code: string | null }>;
}

interface RolePermissionRow {
  permissions: SupabaseRelation<{ code: string | null }>;
}

interface ClinicRolePermissionRow {
  is_enabled: boolean | null;
  permissions: SupabaseRelation<{ code: string | null }>;
}

export interface MobileAppContext {
  userId: string;
  userEmail: string;
  userDisplayName: string;
  activeMembership: ActiveClinicOption;
  memberships: ActiveClinicOption[];
  permissions: string[];
  accessToken: string;
  hasPermission: (code: string) => boolean;
  hasAnyPermission: (codes: readonly string[]) => boolean;
}

export interface SerializedMobileAppContext {
  user: {
    id: string;
    email: string;
    displayName: string;
  };
  activeMembership: ActiveClinicOption;
  memberships: ActiveClinicOption[];
  permissions: string[];
}

export function getBearerToken(request: Request) {
  const authorization = request.headers.get("authorization")?.trim();
  if (!authorization) {
    return null;
  }

  const [scheme, token] = authorization.split(/\s+/, 2);
  if (scheme?.toLowerCase() !== "bearer" || !token?.trim()) {
    return null;
  }

  return token.trim();
}

export function createSupabaseMobileClient(accessToken: string) {
  return createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  });
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) {
    return null;
  }

  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value;
}

function normalizeOptionalText(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function titleCaseIdentifier(value: string) {
  const normalized = value
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) {
    return null;
  }

  return normalized
    .split(" ")
    .map((part) => (part.length <= 2 ? part.toUpperCase() : `${part[0].toUpperCase()}${part.slice(1)}`))
    .join(" ");
}

function resolveUserDisplayName(user: { email?: string | null; user_metadata?: Record<string, unknown> | null }) {
  const metadata = user.user_metadata ?? {};
  const metadataName =
    normalizeOptionalText(metadata.full_name) ??
    normalizeOptionalText(metadata.name) ??
    normalizeOptionalText(metadata.display_name);

  if (metadataName) {
    return metadataName;
  }

  if (user.email) {
    return titleCaseIdentifier(user.email.split("@")[0]) ?? user.email;
  }

  return "Usuário responsável";
}

export function resolveRequestedClinicId(request: Request, bodyClinicId?: string | null) {
  const url = new URL(request.url);
  return (
    bodyClinicId?.trim() ||
    request.headers.get("x-covet-clinic-id")?.trim() ||
    url.searchParams.get("clinicId")?.trim() ||
    null
  );
}

export function serializeMobileAppContext(context: MobileAppContext): SerializedMobileAppContext {
  return {
    user: {
      id: context.userId,
      email: context.userEmail,
      displayName: context.userDisplayName
    },
    activeMembership: context.activeMembership,
    memberships: context.memberships,
    permissions: context.permissions
  };
}

export async function getMobileAppContext(
  request: Request,
  options: { clinicId?: string | null } = {}
): Promise<MobileAppContext | null> {
  const accessToken = getBearerToken(request);
  if (!accessToken) {
    return null;
  }

  const supabase = createSupabaseMobileClient(accessToken);
  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser(accessToken);

  if (userError || !user) {
    return null;
  }

  const membershipsResult = await supabase
    .from("clinic_memberships")
    .select("clinic_id, role_id, activated_at, clinics(name, theme_id), roles(name, code)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("activated_at", { ascending: false });

  const membershipRows = (membershipsResult.data ?? []) as MembershipRow[];
  const memberships = membershipRows.map((membership) => {
    const role = firstRelationItem(membership.roles);

    return {
      clinicId: membership.clinic_id,
      roleId: membership.role_id,
      roleCode: role?.code ?? "USER",
      activatedAt: membership.activated_at,
      clinicName: firstRelationItem(membership.clinics)?.name ?? "Clínica sem nome",
      roleName: getRoleDisplayName(role?.code, role?.name),
      themeId: firstRelationItem(membership.clinics)?.theme_id ?? "oceano"
    };
  });

  const requestedClinicId = options.clinicId?.trim() || null;
  const activeMembership = requestedClinicId
    ? memberships.find((membership) => membership.clinicId === requestedClinicId) ?? null
    : resolveActiveClinic(memberships, null);
  if (!activeMembership) {
    return null;
  }

  const [rolePermissionsResult, clinicRolePermissionsResult] = await Promise.all([
    supabase.from("role_permissions").select("permissions(code)").eq("role_id", activeMembership.roleId),
    supabase
      .from("clinic_role_permissions")
      .select("is_enabled, permissions(code)")
      .eq("clinic_id", activeMembership.clinicId)
      .eq("role_id", activeMembership.roleId)
  ]);

  const basePermissions = normalizePermissionCodes(
    (rolePermissionsResult.data ?? []).map((row) => {
      const permission = firstRelationItem((row as RolePermissionRow).permissions);
      return permission?.code ?? null;
    })
  );

  const permissionOverrides = clinicRolePermissionsResult.error
    ? []
    : (clinicRolePermissionsResult.data ?? []).map((row) => {
        const permission = firstRelationItem((row as ClinicRolePermissionRow).permissions);
        return {
          code: permission?.code ?? null,
          enabled: (row as ClinicRolePermissionRow).is_enabled
        };
      });

  const permissions =
    clinicRolePermissionsResult.error &&
    !isMissingRelationError(clinicRolePermissionsResult.error, ["clinic_role_permissions"])
      ? basePermissions
      : resolveEffectivePermissionCodes(basePermissions, permissionOverrides);

  return {
    userId: user.id,
    userEmail: user.email ?? "usuario@covet.local",
    userDisplayName: resolveUserDisplayName(user),
    activeMembership,
    memberships,
    permissions,
    accessToken,
    hasPermission: (code: string) => hasPermission(permissions, code),
    hasAnyPermission: (codes: readonly string[]) => hasAnyPermission(permissions, codes)
  };
}
