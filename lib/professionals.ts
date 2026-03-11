import type { SupabaseClient } from "@supabase/supabase-js";

type AnySupabaseClient = SupabaseClient<any, "public", any>;
type SupabaseRelation<T> = T | T[] | null;

export interface ClinicProfessionalRow {
  user_id: string;
  full_name: string | null;
  email: string | null;
  role_code: string | null;
  role_name: string | null;
}

export interface ClinicProfessional {
  userId: string;
  fullName: string;
  email: string | null;
  roleCode: string | null;
  roleName: string | null;
}

interface FallbackClinicProfessionalRow {
  user_id: string;
  invited_email?: string | null;
  roles?: SupabaseRelation<{ code: string | null; name: string | null }>;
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

export function resolveProfessionalName(input: {
  userId: string;
  fullName?: string | null;
  email?: string | null;
}) {
  const fullName = normalizeOptionalText(input.fullName);
  if (fullName) {
    return fullName;
  }

  const email = normalizeOptionalText(input.email);
  if (email) {
    return titleCaseIdentifier(email.split("@")[0]) ?? email;
  }

  return `Profissional ${input.userId.slice(0, 8)}`;
}

export async function listClinicProfessionals(
  supabase: AnySupabaseClient,
  clinicId: string
): Promise<ClinicProfessional[]> {
  const { data, error } = await supabase.rpc("list_clinic_professionals", {
    p_clinic_id: clinicId
  });

  if (error || !data) {
    const fallbackResult = await supabase
      .from("clinic_memberships")
      .select("user_id, invited_email, roles(code, name)")
      .eq("clinic_id", clinicId)
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(100);

    if (fallbackResult.error || !fallbackResult.data) {
      return [];
    }

    return (fallbackResult.data as FallbackClinicProfessionalRow[])
      .map((row) => {
        const role = firstRelationItem(row.roles);
        return {
          userId: row.user_id,
          fullName: resolveProfessionalName({
            userId: row.user_id,
            email: row.invited_email ?? null
          }),
          email: normalizeOptionalText(row.invited_email),
          roleCode: normalizeOptionalText(role?.code),
          roleName: normalizeOptionalText(role?.name)
        };
      })
      .sort((left, right) => left.fullName.localeCompare(right.fullName, "pt-BR"));
  }

  return (data as ClinicProfessionalRow[])
    .map((row) => ({
      userId: row.user_id,
      fullName: resolveProfessionalName({
        userId: row.user_id,
        fullName: row.full_name,
        email: row.email
      }),
      email: normalizeOptionalText(row.email),
      roleCode: normalizeOptionalText(row.role_code),
      roleName: normalizeOptionalText(row.role_name)
    }))
    .sort((left, right) => left.fullName.localeCompare(right.fullName, "pt-BR"));
}

export function createProfessionalNameMap(professionals: ClinicProfessional[]) {
  return new Map(professionals.map((professional) => [professional.userId, professional.fullName] as const));
}

export function formatProfessionalName(
  professionalId: string | null,
  professionalNames: ReadonlyMap<string, string>,
  options?: { unassignedLabel?: string }
) {
  if (!professionalId) {
    return options?.unassignedLabel ?? "Sem profissional";
  }

  return professionalNames.get(professionalId) ?? `Profissional ${professionalId.slice(0, 8)}`;
}

export function formatProfessionalDescription(professional: ClinicProfessional) {
  const details = [professional.roleName, professional.email].filter(
    (value): value is string => typeof value === "string" && value.trim().length > 0
  );

  if (details.length === 0) {
    return undefined;
  }

  return details.join(" - ");
}
