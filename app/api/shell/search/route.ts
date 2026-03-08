import { NextResponse } from "next/server";
import { getRequestAppContext } from "@/lib/request-app-context";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 30;

type SupabaseRelation<T> = T | T[] | null;

interface SearchSectionItem {
  id: string;
  type: "customer" | "pet" | "appointment" | "quote";
  title: string;
  subtitle: string;
  meta?: string | null;
  href: string;
}

interface SearchSection {
  key: string;
  label: string;
  items: SearchSectionItem[];
}

interface PetSearchRow {
  id: string;
  customer_id: string;
  name: string;
  species: string;
  breed: string | null;
}

interface QuoteSearchRow {
  id: string;
  quote_number: number | null;
  title: string | null;
  status: string;
  total: number | string | null;
  customer_id: string;
  pet_id: string | null;
}

interface AppointmentSearchRow {
  id: string;
  appointment_type: "clinical" | "grooming";
  scheduled_start: string;
  status: string;
  notes: string | null;
  customers: SupabaseRelation<{ full_name: string | null }>;
  pets: SupabaseRelation<{ name: string | null }>;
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

function normalizeSearchTerm(value: string | null) {
  return value?.trim().replace(/\s+/g, " ") ?? "";
}

function normalizeSearchToken(value: string) {
  return value.replace(/[,%()]/g, " ").trim();
}

function toNumber(value: number | string | null | undefined) {
  if (typeof value === "number") {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number(value);
    if (!Number.isNaN(parsed)) {
      return parsed;
    }
  }

  return 0;
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
  }).format(value);
}

function formatDateTime(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "-";
  }

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(parsed);
}

function includesSearch(haystack: Array<string | null | undefined>, query: string) {
  const normalized = query.toLocaleLowerCase("pt-BR");
  return haystack
    .map((value) => value?.toLocaleLowerCase("pt-BR") ?? "")
    .some((value) => value.includes(normalized));
}

function quoteStatusLabel(status: string) {
  if (status === "draft") return "Rascunho";
  if (status === "sent") return "Enviado";
  if (status === "approved") return "Aceito";
  if (status === "rejected") return "Rejeitado";
  if (status === "converted") return "Convertido";
  return status;
}

function appointmentStatusLabel(status: string) {
  if (status === "scheduled") return "Agendado";
  if (status === "in_progress") return "Em execução";
  if (status === "completed") return "Finalizado";
  if (status === "cancelled") return "Cancelado";
  return status;
}

async function searchCustomers(args: {
  clinicId: string;
  ilike: string;
  supabase: ReturnType<typeof createSupabaseServerClient>;
}) {
  const customersResult = await args.supabase
    .from("customers")
    .select("id, full_name, document, email, phone")
    .eq("clinic_id", args.clinicId)
    .is("deleted_at", null)
    .or(
      `full_name.ilike.${args.ilike},document.ilike.${args.ilike},email.ilike.${args.ilike},phone.ilike.${args.ilike}`
    )
    .limit(4);

  const items =
    customersResult.data?.map((customer) => ({
      id: customer.id,
      type: "customer" as const,
      title: customer.full_name ?? "Cliente sem nome",
      subtitle: customer.phone ?? customer.email ?? customer.document ?? "Cadastro de cliente",
      meta: customer.document ?? null,
      href: `/clientes/${customer.id}`
    })) ?? [];

  if (items.length === 0) {
    return null;
  }

  return {
    key: "customers",
    label: "Clientes",
    items
  } satisfies SearchSection;
}

async function searchPets(args: {
  clinicId: string;
  ilike: string;
  supabase: ReturnType<typeof createSupabaseServerClient>;
}) {
  const petsResult = await args.supabase
    .from("pets")
    .select("id, customer_id, name, species, breed")
    .eq("clinic_id", args.clinicId)
    .is("deleted_at", null)
    .or(`name.ilike.${args.ilike},species.ilike.${args.ilike},breed.ilike.${args.ilike}`)
    .limit(4);

  const pets = (petsResult.data ?? []) as PetSearchRow[];
  if (pets.length === 0) {
    return null;
  }

  const customerIds = Array.from(new Set(pets.map((pet) => pet.customer_id)));
  const customerLookup = new Map<string, string>();

  if (customerIds.length > 0) {
    const customersResult = await args.supabase
      .from("customers")
      .select("id, full_name")
      .eq("clinic_id", args.clinicId)
      .in("id", customerIds);

    for (const customer of customersResult.data ?? []) {
      customerLookup.set(customer.id, customer.full_name ?? "Tutor sem nome");
    }
  }

  return {
    key: "pets",
    label: "Pets",
    items: pets.map((pet) => ({
      id: pet.id,
      type: "pet" as const,
      title: pet.name,
      subtitle: `${pet.species}${pet.breed ? ` • ${pet.breed}` : ""}`,
      meta: customerLookup.get(pet.customer_id)
        ? `Tutor: ${customerLookup.get(pet.customer_id)}`
        : null,
      href: `/clientes/${pet.customer_id}`
    }))
  } satisfies SearchSection;
}

async function searchQuotes(args: {
  clinicId: string;
  query: string;
  supabase: ReturnType<typeof createSupabaseServerClient>;
}) {
  const quotesResult = await args.supabase
    .from("quotes")
    .select("id, quote_number, title, status, total, customer_id, pet_id, created_at")
    .eq("clinic_id", args.clinicId)
    .order("created_at", { ascending: false })
    .limit(12);

  const quotes = (quotesResult.data ?? []) as QuoteSearchRow[];
  if (quotes.length === 0) {
    return null;
  }

  const customerIds = Array.from(new Set(quotes.map((quote) => quote.customer_id)));
  const petIds = Array.from(
    new Set(quotes.map((quote) => quote.pet_id).filter((value): value is string => Boolean(value)))
  );

  const [customersResult, petsResult] = await Promise.all([
    customerIds.length > 0
      ? args.supabase.from("customers").select("id, full_name").eq("clinic_id", args.clinicId).in("id", customerIds)
      : Promise.resolve({ data: [], error: null }),
    petIds.length > 0
      ? args.supabase.from("pets").select("id, name").eq("clinic_id", args.clinicId).in("id", petIds)
      : Promise.resolve({ data: [], error: null })
  ]);

  const customerLookup = new Map(
    (customersResult.data ?? []).map((row) => [row.id, row.full_name ?? "Cliente sem nome"] as const)
  );
  const petLookup = new Map((petsResult.data ?? []).map((row) => [row.id, row.name] as const));

  const items = quotes
    .filter((quote) =>
      includesSearch(
        [
          quote.quote_number ? `#${quote.quote_number}` : null,
          quote.title,
          quoteStatusLabel(quote.status),
          customerLookup.get(quote.customer_id),
          quote.pet_id ? petLookup.get(quote.pet_id) : null
        ],
        args.query
      )
    )
    .slice(0, 4)
    .map((quote) => ({
      id: quote.id,
      type: "quote" as const,
      title:
        quote.title?.trim() ||
        `Orçamento ${quote.quote_number ? `#${quote.quote_number}` : quote.id.slice(0, 8)}`,
      subtitle: customerLookup.get(quote.customer_id) ?? "Cliente não informado",
      meta: `${quoteStatusLabel(quote.status)} • ${formatCurrency(toNumber(quote.total))}`,
      href: `/orcamentos?quoteId=${quote.id}&mode=view`
    }));

  if (items.length === 0) {
    return null;
  }

  return {
    key: "quotes",
    label: "Orçamentos",
    items
  } satisfies SearchSection;
}

async function searchAppointments(args: {
  clinicId: string;
  query: string;
  supabase: ReturnType<typeof createSupabaseServerClient>;
}) {
  const upcomingFloor = new Date();
  upcomingFloor.setDate(upcomingFloor.getDate() - 30);

  const appointmentsResult = await args.supabase
    .from("appointments")
    .select(
      "id, appointment_type, scheduled_start, status, notes, customers(full_name), pets!appointments_pet_clinic_fk(name)"
    )
    .eq("clinic_id", args.clinicId)
    .gte("scheduled_start", upcomingFloor.toISOString())
    .order("scheduled_start", { ascending: true })
    .limit(12);

  const items = ((appointmentsResult.data ?? []) as AppointmentSearchRow[])
    .filter((appointment) =>
      includesSearch(
        [
          firstRelationItem(appointment.customers)?.full_name,
          firstRelationItem(appointment.pets)?.name,
          appointment.notes,
          appointmentStatusLabel(appointment.status),
          appointment.appointment_type === "grooming" ? "banho e tosa" : "agenda"
        ],
        args.query
      )
    )
    .slice(0, 4)
    .map((appointment) => {
      const date = appointment.scheduled_start.slice(0, 10);
      const moduleHref =
        appointment.appointment_type === "grooming"
          ? `/banho-e-tosa?data=${date}`
          : `/agenda?data=${date}`;

      return {
        id: appointment.id,
        type: "appointment" as const,
        title:
          firstRelationItem(appointment.pets)?.name ??
          firstRelationItem(appointment.customers)?.full_name ??
          "Agendamento",
        subtitle: `${appointment.appointment_type === "grooming" ? "Banho e tosa" : "Agenda"} • ${formatDateTime(appointment.scheduled_start)}`,
        meta: appointmentStatusLabel(appointment.status),
        href: moduleHref
      };
    });

  if (items.length === 0) {
    return null;
  }

  return {
    key: "appointments",
    label: "Agenda",
    items
  } satisfies SearchSection;
}

export async function GET(request: Request) {
  const context = await getRequestAppContext();

  if (!context) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const query = normalizeSearchTerm(new URL(request.url).searchParams.get("q"));

  if (query.length < 3) {
    return NextResponse.json({ query, sections: [] satisfies SearchSection[] });
  }

  const supabase = createSupabaseServerClient();
  const clinicId = context.activeMembership.clinicId;
  const ilike = `%${normalizeSearchToken(query)}%`;

  const tasks: Array<Promise<SearchSection | null>> = [
    context.hasAnyPermission(["customers.read", "customers.write"])
      ? searchCustomers({ clinicId, ilike, supabase })
      : Promise.resolve(null),
    context.hasAnyPermission(["pets.read", "pets.write"])
      ? searchPets({ clinicId, ilike, supabase })
      : Promise.resolve(null),
    context.hasAnyPermission(["quotes.read", "quotes.write", "quotes.convert"])
      ? searchQuotes({ clinicId, query, supabase })
      : Promise.resolve(null),
    context.hasAnyPermission(["agenda.read", "agenda.write"])
      ? searchAppointments({ clinicId, query, supabase })
      : Promise.resolve(null)
  ];

  const sections = (await Promise.all(tasks)).filter(
    (section): section is SearchSection => Boolean(section)
  );

  return NextResponse.json({
    query,
    sections
  });
}
