import type { SupabaseClient } from "@supabase/supabase-js";
import { listClinicProfessionals } from "./professionals";

type AnySupabaseClient = SupabaseClient<any, "public", any>;

export interface ClinicUserDirectoryRow {
  user_id: string;
  full_name: string | null;
  email: string | null;
  membership_status: string | null;
}

export interface ClinicUserDirectoryEntry {
  userId: string;
  fullName: string;
  email: string | null;
  membershipStatus: string | null;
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

export function resolveClinicUserDisplayName(input: {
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

  return "Usuário da clínica";
}

export async function listClinicUserDirectory(
  supabase: AnySupabaseClient,
  clinicId: string
): Promise<ClinicUserDirectoryEntry[]> {
  const { data, error } = await supabase.rpc("list_clinic_user_directory", {
    p_clinic_id: clinicId
  });

  if (error || !data) {
    const professionals = await listClinicProfessionals(supabase, clinicId);
    return professionals.map((professional) => ({
      userId: professional.userId,
      fullName: resolveClinicUserDisplayName({
        fullName: professional.fullName,
        email: professional.email
      }),
      email: normalizeOptionalText(professional.email),
      membershipStatus: "active"
    }));
  }

  return (data as ClinicUserDirectoryRow[])
    .map((row) => ({
      userId: row.user_id,
      fullName: resolveClinicUserDisplayName({
        fullName: row.full_name,
        email: row.email
      }),
      email: normalizeOptionalText(row.email),
      membershipStatus: normalizeOptionalText(row.membership_status)
    }))
    .sort((left, right) => left.fullName.localeCompare(right.fullName, "pt-BR"));
}

export function createClinicUserDirectoryMap(users: ClinicUserDirectoryEntry[]) {
  return new Map(users.map((user) => [user.userId, user] as const));
}

export function formatClinicUserName(
  userId: string | null,
  userDirectory: ReadonlyMap<string, ClinicUserDirectoryEntry>,
  options?: { systemLabel?: string; fallbackName?: string }
) {
  if (!userId) {
    return options?.systemLabel ?? "Sistema";
  }

  return userDirectory.get(userId)?.fullName ?? options?.fallbackName ?? "Usuário da clínica";
}

export function formatClinicUserEmail(
  userId: string | null,
  userDirectory: ReadonlyMap<string, ClinicUserDirectoryEntry>,
  options?: { fallbackEmail?: string }
) {
  if (!userId) {
    return options?.fallbackEmail ?? "Sem e-mail cadastrado";
  }

  return userDirectory.get(userId)?.email ?? options?.fallbackEmail ?? "Sem e-mail cadastrado";
}
