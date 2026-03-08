import type { SupabaseClient } from "@supabase/supabase-js";
import type { AutocompleteOption } from "@/components/ui";
import {
  describeCatalogItemKind,
  type CatalogKind,
  type GroomingCatalogKind
} from "@/lib/catalog";

type AnySupabaseClient = SupabaseClient<any, "public", any>;
type SupabaseRelation<T> = T | T[] | null;

const DEFAULT_LIMIT = 20;

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

function normalizeTerm(term: string) {
  return term.trim().replace(/\s+/g, " ").slice(0, 80);
}

function buildIlikePattern(term: string) {
  const normalized = normalizeTerm(term)
    .replace(/[%_,()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) return "";
  return `%${normalized}%`;
}

function buildCustomerDescription(row: {
  email?: string | null;
  phone?: string | null;
}) {
  if (row.email) return row.email;
  if (row.phone) return row.phone;
  return undefined;
}

function buildProfessionalLabel(row: {
  user_id: string;
  invited_email?: string | null;
}) {
  const email = row.invited_email?.trim();
  if (email) return email;
  return `Profissional ${row.user_id.slice(0, 8)}`;
}

function buildProfessionalDescription(row: {
  user_id: string;
  roles?: SupabaseRelation<{ name: string; code: string }>;
}) {
  const role = firstRelationItem(row.roles);
  if (role?.name) return role.name;
  return `Usuário ${row.user_id.slice(0, 8)}`;
}

export async function searchCustomerOptions(
  supabase: AnySupabaseClient,
  clinicId: string,
  term: string,
  limit = DEFAULT_LIMIT
): Promise<AutocompleteOption[]> {
  const query = buildIlikePattern(term);

  let request = supabase
    .from("customers")
    .select("id, full_name, email, phone, is_active")
    .eq("clinic_id", clinicId)
    .eq("is_active", true)
    .order("full_name", { ascending: true })
    .limit(limit);

  if (query) {
    request = request.or(`full_name.ilike.${query},email.ilike.${query},phone.ilike.${query}`);
  }

  const { data, error } = await request;
  if (error || !data) return [];

  return data.map(
    (row: { id: string; full_name: string; email?: string | null; phone?: string | null }) => ({
      value: row.id,
      label: row.full_name,
      description: buildCustomerDescription(row)
    })
  );
}

export async function searchPetOptions(
  supabase: AnySupabaseClient,
  clinicId: string,
  term: string,
  options?: { customerId?: string | null; limit?: number }
): Promise<AutocompleteOption[]> {
  const query = buildIlikePattern(term);
  const limit = options?.limit ?? DEFAULT_LIMIT;

  let request = supabase
    .from("pets")
    .select("id, name, species, customer_id, is_active")
    .eq("clinic_id", clinicId)
    .eq("is_active", true)
    .order("name", { ascending: true })
    .limit(limit);

  if (options?.customerId) {
    request = request.eq("customer_id", options.customerId);
  }

  if (query) {
    request = request.or(`name.ilike.${query},species.ilike.${query}`);
  }

  const { data, error } = await request;
  if (error || !data) return [];

  return data.map((row: { id: string; name: string; species: string }) => ({
    value: row.id,
    label: row.name,
    description: row.species
  }));
}

export async function searchProfessionalOptions(
  supabase: AnySupabaseClient,
  clinicId: string,
  term: string,
  limit = DEFAULT_LIMIT
): Promise<AutocompleteOption[]> {
  const normalizedTerm = normalizeTerm(term).toLowerCase();

  const { data, error } = await supabase
    .from("clinic_memberships")
    .select("user_id, invited_email, roles(name, code)")
    .eq("clinic_id", clinicId)
    .eq("status", "active")
    .order("created_at", { ascending: true })
    .limit(Math.max(limit * 3, limit));

  if (error || !data) return [];

  return data
    .map(
      (row: {
        user_id: string;
        invited_email?: string | null;
        roles?: SupabaseRelation<{ name: string; code: string }>;
      }) => ({
        value: row.user_id,
        label: buildProfessionalLabel(row),
        description: buildProfessionalDescription(row)
      })
    )
    .filter((row) => {
      if (!normalizedTerm) return true;
      const haystack = `${row.label} ${row.description ?? ""} ${row.value}`.toLowerCase();
      return haystack.includes(normalizedTerm);
    })
    .slice(0, limit);
}

export async function searchPackageOptions(
  supabase: AnySupabaseClient,
  clinicId: string,
  term: string,
  limit = DEFAULT_LIMIT
): Promise<AutocompleteOption[]> {
  const query = buildIlikePattern(term);

  let request = supabase
    .from("packages")
    .select("id, name, code, is_active")
    .eq("clinic_id", clinicId)
    .eq("is_active", true)
    .order("name", { ascending: true })
    .limit(limit);

  if (query) {
    request = request.or(`name.ilike.${query},code.ilike.${query}`);
  }

  const { data, error } = await request;
  if (error || !data) return [];

  return data.map((row: { id: string; name: string; code?: string | null }) => ({
    value: row.id,
    label: row.name,
    description: row.code ?? undefined
  }));
}

export async function searchCatalogItemOptions(
  supabase: AnySupabaseClient,
  clinicId: string,
  term: string,
  options?: {
    limit?: number;
    includeInactive?: boolean;
    kind?: CatalogKind;
    groomingKinds?: GroomingCatalogKind[];
  }
): Promise<AutocompleteOption[]> {
  const query = buildIlikePattern(term);
  const limit = options?.limit ?? DEFAULT_LIMIT;

  let request = supabase
    .from("catalog_items")
    .select("id, name, sku, kind, grooming_service_kind, is_active")
    .eq("clinic_id", clinicId)
    .order("name", { ascending: true })
    .limit(limit);

  if (!options?.includeInactive) {
    request = request.eq("is_active", true);
  }

  if (options?.kind) {
    request = request.eq("kind", options.kind);
  }

  if (options?.groomingKinds?.length) {
    request = request.in("grooming_service_kind", options.groomingKinds);
  }

  if (query) {
    request = request.or(`name.ilike.${query},sku.ilike.${query}`);
  }

  const { data, error } = await request;
  if (error || !data) return [];

  return data.map(
    (row: {
      id: string;
      name: string;
      sku?: string | null;
      kind: CatalogKind;
      grooming_service_kind?: GroomingCatalogKind | null;
    }) => ({
      value: row.id,
      label: row.name,
      description: row.sku
        ? `${describeCatalogItemKind(row.kind, row.grooming_service_kind ?? null)} - ${row.sku}`
        : describeCatalogItemKind(row.kind, row.grooming_service_kind ?? null)
    })
  );
}

export async function searchVaccinationOptions(
  supabase: AnySupabaseClient,
  clinicId: string,
  term: string,
  options?: { customerId?: string | null; petId?: string | null; limit?: number }
): Promise<AutocompleteOption[]> {
  const query = buildIlikePattern(term);
  const limit = options?.limit ?? DEFAULT_LIMIT;

  let request = supabase
    .from("vaccinations")
    .select("id, vaccine_name, dose, customer_id, pet_id, status")
    .eq("clinic_id", clinicId)
    .order("vaccine_name", { ascending: true })
    .limit(limit);

  if (options?.customerId) {
    request = request.eq("customer_id", options.customerId);
  }

  if (options?.petId) {
    request = request.eq("pet_id", options.petId);
  }

  if (query) {
    request = request.or(`vaccine_name.ilike.${query},dose.ilike.${query}`);
  }

  const { data, error } = await request;
  if (error || !data) return [];

  return data.map(
    (row: { id: string; vaccine_name: string; dose?: string | null; status: string }) => ({
      value: row.id,
      label: row.vaccine_name,
      description: row.dose ? `${row.dose} - ${row.status}` : row.status
    })
  );
}
