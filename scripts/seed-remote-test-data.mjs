import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { createClient } from "@supabase/supabase-js";

const SAO_PAULO_OFFSET_HOURS = 3;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const targetClinicId = process.env.TARGET_CLINIC_ID || null;

if (!supabaseUrl) {
  throw new Error("Defina NEXT_PUBLIC_SUPABASE_URL antes de executar a seed remota.");
}

if (!serviceRoleKey) {
  throw new Error("Defina SUPABASE_SERVICE_ROLE_KEY antes de executar a seed remota.");
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const sqlPath = path.join(process.cwd(), "supabase", "seed-test-data.sql");
const sqlText = fs.readFileSync(sqlPath, "utf8");

function extractJsonArray(marker) {
  const markerIndex = sqlText.indexOf(marker);
  if (markerIndex === -1) {
    throw new Error(`Marcador nao encontrado na seed SQL: ${marker}`);
  }

  const start = sqlText.indexOf("'[", markerIndex);
  const end = sqlText.indexOf("]'::jsonb", start);
  if (start === -1 || end === -1) {
    throw new Error(`Bloco JSON nao encontrado apos o marcador: ${marker}`);
  }

  return JSON.parse(sqlText.slice(start + 1, end + 1));
}

const seed = {
  catalogItems: extractJsonArray("insert into public.catalog_items"),
  stockMovements: extractJsonArray("insert into public.stock_movements"),
  packages: extractJsonArray("insert into public.packages"),
  packageItems: extractJsonArray("insert into public.package_items"),
  customers: extractJsonArray("insert into public.customers"),
  pets: extractJsonArray("insert into public.pets"),
  customerPackages: extractJsonArray("insert into public.customer_packages"),
  appointments: extractJsonArray("insert into public.appointments"),
  appointmentClinicalNotes: extractJsonArray("insert into public.appointment_clinical_notes"),
  vaccinations: extractJsonArray("insert into public.vaccinations"),
  examOrders: extractJsonArray("insert into public.exam_orders"),
  quotes: extractJsonArray("insert into public.quotes"),
  quoteItems: extractJsonArray("insert into public.quote_items"),
  loyaltyRewards: extractJsonArray("insert into public.loyalty_rewards"),
  loyaltyLedgerBonus: extractJsonArray(
    "insert into public.loyalty_ledger (\n    clinic_id,\n    loyalty_account_id,\n    entry_type,\n    points_delta,\n    reason,\n    reference_type,\n    reference_id,\n    expires_at,\n    created_by",
  ),
  quoteShares: extractJsonArray("insert into public.quote_shares"),
};

function formatSaoPauloDate(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function addDays(dateString, days) {
  const [year, month, day] = dateString.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function buildTimestamp(dayOffset, hour, minute) {
  const dateString = addDays(today, dayOffset);
  const [year, month, day] = dateString.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day, hour + SAO_PAULO_OFFSET_HOURS, minute, 0));
  return utc.toISOString();
}

function buildTimestampWithDuration(dayOffset, hour, minute, durationMinutes) {
  const dateString = addDays(today, dayOffset);
  const [year, month, day] = dateString.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day, hour + SAO_PAULO_OFFSET_HOURS, minute, 0));
  utc.setUTCMinutes(utc.getUTCMinutes() + durationMinutes);
  return utc.toISOString();
}

function normalizeNumeric(value, decimals) {
  return Number(value ?? 0).toFixed(decimals);
}

function chunk(items, size = 100) {
  const groups = [];
  for (let index = 0; index < items.length; index += size) {
    groups.push(items.slice(index, index + size));
  }
  return groups;
}

function unique(values) {
  return [...new Set(values.filter((value) => value !== null && value !== undefined))];
}

async function runQuery(query, context) {
  const { data, error } = await query;
  if (error) {
    throw new Error(`${context}: ${error.message}`);
  }
  return data;
}

async function fetchByColumn(table, clinicId, select, column, values, extra = []) {
  if (!values.length) {
    return [];
  }

  const allRows = [];
  for (const group of chunk(unique(values), 50)) {
    let query = supabase.from(table).select(select).eq("clinic_id", clinicId).in(column, group);
    for (const filter of extra) {
      if (filter.operator === "eq") {
        query = query.eq(filter.column, filter.value);
      } else if (filter.operator === "neq") {
        query = query.neq(filter.column, filter.value);
      } else {
        throw new Error(`Operador nao suportado: ${filter.operator}`);
      }
    }
    const rows = await runQuery(query, `Falha ao consultar ${table}`);
    allRows.push(...rows);
  }
  return allRows;
}

function buildMap(rows, keySelector) {
  return new Map(rows.map((row) => [keySelector(row), row]));
}

async function insertMissingRows({
  table,
  rows,
  existingRows,
  keySelector,
  label,
  serializeRow = (row) => row,
}) {
  const existingKeys = new Set(existingRows.map((row) => keySelector(row)));
  const missingRows = rows.filter((row) => !existingKeys.has(keySelector(row)));

  if (!missingRows.length) {
    return { inserted: 0, existing: rows.length };
  }

  for (const group of chunk(missingRows, 100)) {
    await runQuery(
      supabase.from(table).insert(group.map((row) => serializeRow(row))),
      `Falha ao inserir ${label}`,
    );
  }

  return { inserted: missingRows.length, existing: rows.length - missingRows.length };
}

function quoteItemKey(row) {
  return [
    row.quote_id,
    row.item_type,
    row.catalog_item_id ?? "",
    row.package_id ?? "",
    row.vaccination_id ?? "",
    normalizeNumeric(row.quantity, 3),
    normalizeNumeric(row.unit_price, 2),
    normalizeNumeric(row.item_discount, 2),
    row.description ?? "",
  ].join("|");
}

const today = formatSaoPauloDate();

async function resolveContext() {
  let clinicQuery = supabase
    .from("clinics")
    .select("id,name,created_by,is_active,created_at")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1);

  if (targetClinicId) {
    clinicQuery = clinicQuery.eq("id", targetClinicId);
  }

  const clinics = await runQuery(clinicQuery, "Falha ao buscar clinica ativa");
  const clinic = clinics[0];

  if (!clinic) {
    throw new Error("Nenhuma clinica ativa encontrada para aplicar a seed.");
  }

  const activeMembers = await runQuery(
    supabase
      .from("clinic_memberships")
      .select("user_id,status,created_at")
      .eq("clinic_id", clinic.id)
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(1),
    "Falha ao buscar membro ativo da clinica",
  );

  const actorId = activeMembers[0]?.user_id || clinic.created_by;
  if (!actorId) {
    throw new Error(`Nao foi possivel resolver o autor da seed para a clinica ${clinic.id}.`);
  }

  return { clinic, actorId };
}

async function ensureLoyaltyRule(clinicId, actorId) {
  const existingRows = await runQuery(
    supabase.from("loyalty_rules").select("id,clinic_id").eq("clinic_id", clinicId).limit(1),
    "Falha ao buscar regra de fidelidade",
  );

  const payload = {
    clinic_id: clinicId,
    points_factor: 1.25,
    package_multiplier: 1.4,
    redeem_percent_cap: 25,
    redeem_value_per_point: 0.1,
    expiration_days: 365,
    is_active: true,
  };

  if (!existingRows.length) {
    await runQuery(
      supabase.from("loyalty_rules").insert({ ...payload, created_by: actorId }),
      "Falha ao inserir regra de fidelidade",
    );
    return { inserted: 1, updated: 0 };
  }

  await runQuery(
    supabase.from("loyalty_rules").update(payload).eq("clinic_id", clinicId),
    "Falha ao atualizar regra de fidelidade",
  );
  return { inserted: 0, updated: 1 };
}

async function updateByNote(table, clinicId, note, payload, extraFilters = []) {
  let query = supabase.from(table).update(payload).eq("clinic_id", clinicId).eq("notes", note);
  for (const filter of extraFilters) {
    if (filter.operator === "eq") {
      query = query.eq(filter.column, filter.value);
    } else if (filter.operator === "neq") {
      query = query.neq(filter.column, filter.value);
    } else {
      throw new Error(`Operador nao suportado: ${filter.operator}`);
    }
  }
  await runQuery(query, `Falha ao atualizar ${table} (${note})`);
}

async function main() {
  const { clinic, actorId } = await resolveContext();
  const stats = [];
  const stat = (label, values) => stats.push({ label, ...values });

  const catalogRows = seed.catalogItems.map((item) => ({
    clinic_id: clinic.id,
    ...item,
    created_by: actorId,
  }));
  const existingCatalog = await fetchByColumn(
    "catalog_items",
    clinic.id,
    "id,sku,name",
    "sku",
    seed.catalogItems.map((item) => item.sku),
  );
  stat(
    "catalog_items",
    await insertMissingRows({
      table: "catalog_items",
      rows: catalogRows,
      existingRows: existingCatalog,
      keySelector: (row) => row.sku,
      label: "itens de catalogo",
    }),
  );
  const catalogMap = buildMap(
    await fetchByColumn(
      "catalog_items",
      clinic.id,
      "id,sku,name",
      "sku",
      seed.catalogItems.map((item) => item.sku),
    ),
    (row) => row.sku,
  );

  const stockRows = seed.stockMovements.map((movement) => ({
    clinic_id: clinic.id,
    catalog_item_id: catalogMap.get(movement.sku).id,
    movement_type: movement.movement_type,
    quantity: movement.quantity,
    unit_cost: movement.unit_cost,
    reason: movement.reason,
    reference_type: "seed_test",
    created_by: actorId,
  }));
  const existingStock = await fetchByColumn(
    "stock_movements",
    clinic.id,
    "catalog_item_id,reason,reference_type",
    "reason",
    seed.stockMovements.map((movement) => movement.reason),
    [{ column: "reference_type", operator: "eq", value: "seed_test" }],
  );
  stat(
    "stock_movements",
    await insertMissingRows({
      table: "stock_movements",
      rows: stockRows,
      existingRows: existingStock,
      keySelector: (row) => `${row.catalog_item_id}|${row.reason}|${row.reference_type}`,
      label: "movimentacoes de estoque",
    }),
  );

  const packageRows = seed.packages.map((pkg) => ({
    clinic_id: clinic.id,
    ...pkg,
    created_by: actorId,
  }));
  const existingPackages = await fetchByColumn(
    "packages",
    clinic.id,
    "id,code,name",
    "code",
    seed.packages.map((pkg) => pkg.code),
  );
  stat(
    "packages",
    await insertMissingRows({
      table: "packages",
      rows: packageRows,
      existingRows: existingPackages,
      keySelector: (row) => row.code,
      label: "pacotes",
    }),
  );
  const packageMap = buildMap(
    await fetchByColumn(
      "packages",
      clinic.id,
      "id,code,name",
      "code",
      seed.packages.map((pkg) => pkg.code),
    ),
    (row) => row.code,
  );

  const packageItemRows = seed.packageItems.map((item) => ({
    clinic_id: clinic.id,
    package_id: packageMap.get(item.package_code).id,
    catalog_item_id: catalogMap.get(item.sku).id,
    quantity: item.quantity,
    unit_price: item.unit_price,
    created_by: actorId,
  }));
  const existingPackageItems = await fetchByColumn(
    "package_items",
    clinic.id,
    "package_id,catalog_item_id",
    "package_id",
    packageItemRows.map((row) => row.package_id),
  );
  stat(
    "package_items",
    await insertMissingRows({
      table: "package_items",
      rows: packageItemRows,
      existingRows: existingPackageItems,
      keySelector: (row) => `${row.package_id}|${row.catalog_item_id}`,
      label: "itens de pacote",
    }),
  );

  const customerRows = seed.customers.map((customer) => ({
    clinic_id: clinic.id,
    ...customer,
    created_by: actorId,
  }));
  const existingCustomers = await fetchByColumn(
    "customers",
    clinic.id,
    "id,document,full_name",
    "document",
    seed.customers.map((customer) => customer.document),
  );
  stat(
    "customers",
    await insertMissingRows({
      table: "customers",
      rows: customerRows,
      existingRows: existingCustomers,
      keySelector: (row) => row.document,
      label: "clientes",
    }),
  );
  const customerMap = buildMap(
    await fetchByColumn(
      "customers",
      clinic.id,
      "id,document,full_name",
      "document",
      seed.customers.map((customer) => customer.document),
    ),
    (row) => row.document,
  );

  const petRows = seed.pets.map((pet) => ({
    clinic_id: clinic.id,
    customer_id: customerMap.get(pet.customer_document).id,
    name: pet.name,
    species: pet.species,
    breed: pet.breed,
    sex: pet.sex,
    birth_date: addDays(today, -pet.age_days),
    weight_kg: pet.weight_kg,
    notes: pet.notes,
    created_by: actorId,
  }));
  const existingPets = await fetchByColumn(
    "pets",
    clinic.id,
    "id,notes,name,customer_id",
    "notes",
    seed.pets.map((pet) => pet.notes),
  );
  stat(
    "pets",
    await insertMissingRows({
      table: "pets",
      rows: petRows,
      existingRows: existingPets,
      keySelector: (row) => row.notes,
      label: "pets",
    }),
  );
  const petMap = buildMap(
    await fetchByColumn(
      "pets",
      clinic.id,
      "id,notes,name,customer_id",
      "notes",
      seed.pets.map((pet) => pet.notes),
    ),
    (row) => row.notes,
  );

  const customerPackageRows = seed.customerPackages.map((customerPackage) => ({
    clinic_id: clinic.id,
    customer_id: customerMap.get(customerPackage.customer_document).id,
    package_id: packageMap.get(customerPackage.package_code).id,
    status: customerPackage.status,
    start_date: addDays(today, customerPackage.start_offset_days),
    expires_at: addDays(today, customerPackage.expire_offset_days),
    notes: customerPackage.notes,
    created_by: actorId,
  }));
  const existingCustomerPackages = await fetchByColumn(
    "customer_packages",
    clinic.id,
    "notes",
    "notes",
    seed.customerPackages.map((item) => item.notes),
  );
  stat(
    "customer_packages",
    await insertMissingRows({
      table: "customer_packages",
      rows: customerPackageRows,
      existingRows: existingCustomerPackages,
      keySelector: (row) => row.notes,
      label: "vinculos de pacote",
    }),
  );

  const appointmentRows = seed.appointments.map((appointment) => ({
    clinic_id: clinic.id,
    customer_id: customerMap.get(appointment.customer_document).id,
    pet_id: petMap.get(appointment.pet_note).id,
    professional_id: null,
    appointment_type: appointment.appointment_type,
    scheduled_start: buildTimestamp(
      appointment.day_offset,
      appointment.hour_of_day,
      appointment.minute_of_hour,
    ),
    scheduled_end: buildTimestampWithDuration(
      appointment.day_offset,
      appointment.hour_of_day,
      appointment.minute_of_hour,
      appointment.duration_minutes,
    ),
    status: appointment.status,
    cancellation_reason: appointment.cancellation_reason,
    notes: appointment.notes,
    grooming_service_mode: appointment.grooming_service_mode ?? null,
    grooming_bath_catalog_item_id: appointment.grooming_bath_sku
      ? catalogItemMap.get(appointment.grooming_bath_sku)?.id ?? null
      : null,
    grooming_bath_label: appointment.grooming_bath_label ?? null,
    grooming_bath_price: appointment.grooming_bath_price ?? null,
    grooming_trim_catalog_item_id: appointment.grooming_trim_sku
      ? catalogItemMap.get(appointment.grooming_trim_sku)?.id ?? null
      : null,
    grooming_trim_label: appointment.grooming_trim_label ?? null,
    grooming_trim_price: appointment.grooming_trim_price ?? null,
    created_by: actorId,
  }));
  const existingAppointments = await fetchByColumn(
    "appointments",
    clinic.id,
    "id,notes,status",
    "notes",
    seed.appointments.map((appointment) => appointment.notes),
  );
  stat(
    "appointments",
    await insertMissingRows({
      table: "appointments",
      rows: appointmentRows,
      existingRows: existingAppointments,
      keySelector: (row) => row.notes,
      label: "agendamentos",
    }),
  );
  const appointmentMap = buildMap(
    await fetchByColumn(
      "appointments",
      clinic.id,
      "id,notes,status",
      "notes",
      seed.appointments.map((appointment) => appointment.notes),
    ),
    (row) => row.notes,
  );

  const clinicalNoteRows = seed.appointmentClinicalNotes.map((note) => ({
    clinic_id: clinic.id,
    appointment_id: appointmentMap.get(note.appointment_note).id,
    note_type: note.note_type,
    note: note.note,
    is_private: note.is_private,
    created_by: actorId,
  }));
  const existingClinicalNotes = await fetchByColumn(
    "appointment_clinical_notes",
    clinic.id,
    "appointment_id,note",
    "appointment_id",
    clinicalNoteRows.map((row) => row.appointment_id),
  );
  stat(
    "appointment_clinical_notes",
    await insertMissingRows({
      table: "appointment_clinical_notes",
      rows: clinicalNoteRows,
      existingRows: existingClinicalNotes,
      keySelector: (row) => `${row.appointment_id}|${row.note}`,
      label: "notas clinicas",
    }),
  );

  const vaccinationRows = seed.vaccinations.map((vaccination) => ({
    clinic_id: clinic.id,
    customer_id: customerMap.get(vaccination.customer_document).id,
    pet_id: petMap.get(vaccination.pet_note).id,
    appointment_id: vaccination.appointment_note
      ? appointmentMap.get(vaccination.appointment_note).id
      : null,
    vaccine_name: vaccination.vaccine_name,
    dose: vaccination.dose,
    application_date: null,
    next_due_date: addDays(today, vaccination.next_due_offset_days),
    status: "scheduled",
    batch_number: vaccination.batch_number,
    manufacturer: vaccination.manufacturer,
    notes: vaccination.notes,
    created_by: actorId,
  }));
  const existingVaccinations = await fetchByColumn(
    "vaccinations",
    clinic.id,
    "id,notes,status",
    "notes",
    seed.vaccinations.map((vaccination) => vaccination.notes),
  );
  stat(
    "vaccinations",
    await insertMissingRows({
      table: "vaccinations",
      rows: vaccinationRows,
      existingRows: existingVaccinations,
      keySelector: (row) => row.notes,
      label: "vacinas",
    }),
  );
  await updateByNote(
    "vaccinations",
    clinic.id,
    "[SEED TEST] vacc-aurora-v10",
    {
      status: "completed",
      application_date: addDays(today, -60),
      next_due_date: addDays(today, 305),
    },
    [{ column: "status", operator: "eq", value: "scheduled" }],
  );
  await updateByNote(
    "vaccinations",
    clinic.id,
    "[SEED TEST] vacc-mel-v4",
    {
      status: "completed",
      application_date: addDays(today, -30),
      next_due_date: addDays(today, 335),
    },
    [{ column: "status", operator: "eq", value: "scheduled" }],
  );
  await updateByNote(
    "vaccinations",
    clinic.id,
    "[SEED TEST] vacc-theo-rabica",
    { status: "cancelled" },
    [{ column: "status", operator: "eq", value: "scheduled" }],
  );
  await updateByNote(
    "vaccinations",
    clinic.id,
    "[SEED TEST] vacc-luna-giardia",
    { status: "overdue" },
    [{ column: "status", operator: "eq", value: "scheduled" }],
  );
  await updateByNote(
    "vaccinations",
    clinic.id,
    "[SEED TEST] vacc-simba-rabica",
    {
      status: "completed",
      application_date: addDays(today, -120),
      next_due_date: addDays(today, 245),
    },
    [{ column: "status", operator: "eq", value: "scheduled" }],
  );
  const vaccinationMap = buildMap(
    await fetchByColumn(
      "vaccinations",
      clinic.id,
      "id,notes,vaccine_name,dose,status",
      "notes",
      seed.vaccinations.map((vaccination) => vaccination.notes),
    ),
    (row) => row.notes,
  );

  const examRows = seed.examOrders.map((exam) => ({
    clinic_id: clinic.id,
    customer_id: customerMap.get(exam.customer_document).id,
    pet_id: petMap.get(exam.pet_note).id,
    appointment_id: exam.appointment_note ? appointmentMap.get(exam.appointment_note).id : null,
    exam_name: exam.exam_name,
    exam_category: exam.exam_category,
    laboratory_name: exam.laboratory_name,
    requested_date: addDays(today, exam.request_offset_days),
    result_due_date: addDays(today, exam.due_offset_days),
    status: "requested",
    notes: exam.notes,
    created_by: actorId,
  }));
  const existingExams = await fetchByColumn(
    "exam_orders",
    clinic.id,
    "id,notes,status,requested_date",
    "notes",
    seed.examOrders.map((exam) => exam.notes),
  );
  stat(
    "exam_orders",
    await insertMissingRows({
      table: "exam_orders",
      rows: examRows,
      existingRows: existingExams,
      keySelector: (row) => row.notes,
      label: "solicitacoes de exame",
    }),
  );
  const examMap = buildMap(
    await fetchByColumn(
      "exam_orders",
      clinic.id,
      "id,notes,status,requested_date",
      "notes",
      seed.examOrders.map((exam) => exam.notes),
    ),
    (row) => row.notes,
  );
  await updateByNote(
    "exam_orders",
    clinic.id,
    "[SEED TEST] exam-romeu-hemograma",
    {
      status: "completed",
      collection_date: examMap.get("[SEED TEST] exam-romeu-hemograma").requested_date,
      result_date: addDays(
        examMap.get("[SEED TEST] exam-romeu-hemograma").requested_date,
        1,
      ),
      result_summary: "Hemograma dentro dos parametros esperados para o porte.",
    },
    [{ column: "status", operator: "eq", value: "requested" }],
  );
  await updateByNote(
    "exam_orders",
    clinic.id,
    "[SEED TEST] exam-simba-bioquimico",
    {
      status: "processing",
      collection_date: examMap.get("[SEED TEST] exam-simba-bioquimico").requested_date,
    },
    [{ column: "status", operator: "eq", value: "requested" }],
  );
  await updateByNote(
    "exam_orders",
    clinic.id,
    "[SEED TEST] exam-luna-preop",
    {
      status: "collected",
      collection_date: examMap.get("[SEED TEST] exam-luna-preop").requested_date,
    },
    [{ column: "status", operator: "eq", value: "requested" }],
  );
  await updateByNote(
    "exam_orders",
    clinic.id,
    "[SEED TEST] exam-bel-controle",
    {
      status: "completed",
      collection_date: examMap.get("[SEED TEST] exam-bel-controle").requested_date,
      result_date: addDays(examMap.get("[SEED TEST] exam-bel-controle").requested_date, 1),
      result_summary: "Serie vermelha e branca sem alteracoes relevantes.",
    },
    [{ column: "status", operator: "eq", value: "requested" }],
  );

  const quoteRows = seed.quotes.map((quote) => ({
    clinic_id: clinic.id,
    customer_id: customerMap.get(quote.customer_document).id,
    pet_id: petMap.get(quote.pet_note).id,
    title: quote.title,
    expires_at: addDays(today, quote.validity_days),
    notes: quote.notes,
    created_by: actorId,
  }));
  const existingQuotes = await fetchByColumn(
    "quotes",
    clinic.id,
    "id,notes,status,title,expires_at,loyalty_discount",
    "notes",
    seed.quotes.map((quote) => quote.notes),
  );
  stat(
    "quotes",
    await insertMissingRows({
      table: "quotes",
      rows: quoteRows,
      existingRows: existingQuotes,
      keySelector: (row) => row.notes,
      label: "orcamentos",
    }),
  );
  const quoteMap = buildMap(
    await fetchByColumn(
      "quotes",
      clinic.id,
      "id,notes,status,title,expires_at,loyalty_discount",
      "notes",
      seed.quotes.map((quote) => quote.notes),
    ),
    (row) => row.notes,
  );

  const quoteItemRows = seed.quoteItems.map((item) => {
    const catalog = item.sku ? catalogMap.get(item.sku) : null;
    const pkg = item.package_code ? packageMap.get(item.package_code) : null;
    const vaccination = item.vaccination_note ? vaccinationMap.get(item.vaccination_note) : null;
    const resolvedDescription =
      item.description ||
      (pkg ? pkg.name : null) ||
      (catalog ? catalog.name : null) ||
      (vaccination
        ? `Vacina: ${vaccination.vaccine_name}${vaccination.dose ? ` - ${vaccination.dose}` : ""}`
        : "");

    return {
      clinic_id: clinic.id,
      quote_id: quoteMap.get(item.quote_note).id,
      item_type: item.item_type,
      catalog_item_id: catalog?.id ?? null,
      package_id: pkg?.id ?? null,
      vaccination_id: vaccination?.id ?? null,
      description: item.description ?? "",
      quantity: item.quantity,
      unit_price: item.unit_price,
      item_discount: item.item_discount,
      created_by: actorId,
      _resolvedDescription: resolvedDescription,
    };
  });
  const existingQuoteItems = await fetchByColumn(
    "quote_items",
    clinic.id,
    "quote_id,item_type,catalog_item_id,package_id,vaccination_id,quantity,unit_price,item_discount,description",
    "quote_id",
    quoteItemRows.map((row) => row.quote_id),
  );
  stat(
    "quote_items",
    await insertMissingRows({
      table: "quote_items",
      rows: quoteItemRows,
      existingRows: existingQuoteItems,
      keySelector: (row) => quoteItemKey({
        ...row,
        description: row.description || row._resolvedDescription || "",
      }),
      label: "itens de orcamento",
      serializeRow: ({ _resolvedDescription, ...row }) => row,
    }),
  );

  stat("loyalty_rules", await ensureLoyaltyRule(clinic.id, actorId));

  const rewardRows = seed.loyaltyRewards.map((reward) => ({
    clinic_id: clinic.id,
    ...reward,
    created_by: actorId,
  }));
  const existingRewards = await fetchByColumn(
    "loyalty_rewards",
    clinic.id,
    "id,name",
    "name",
    seed.loyaltyRewards.map((reward) => reward.name),
  );
  stat(
    "loyalty_rewards",
    await insertMissingRows({
      table: "loyalty_rewards",
      rows: rewardRows,
      existingRows: existingRewards,
      keySelector: (row) => row.name,
      label: "recompensas de fidelidade",
    }),
  );
  const rewardMap = buildMap(
    await fetchByColumn(
      "loyalty_rewards",
      clinic.id,
      "id,name",
      "name",
      seed.loyaltyRewards.map((reward) => reward.name),
    ),
    (row) => row.name,
  );

  const loyaltyCustomerDocs = ["15233456790", "23744567801", "27043456790"];
  const loyaltyAccountRows = loyaltyCustomerDocs.map((document) => ({
    clinic_id: clinic.id,
    customer_id: customerMap.get(document).id,
    created_by: actorId,
  }));
  const existingAccounts = await fetchByColumn(
    "loyalty_accounts",
    clinic.id,
    "id,customer_id",
    "customer_id",
    loyaltyAccountRows.map((row) => row.customer_id),
  );
  stat(
    "loyalty_accounts",
    await insertMissingRows({
      table: "loyalty_accounts",
      rows: loyaltyAccountRows,
      existingRows: existingAccounts,
      keySelector: (row) => row.customer_id,
      label: "contas de fidelidade",
    }),
  );
  const loyaltyAccountMap = buildMap(
    await fetchByColumn(
      "loyalty_accounts",
      clinic.id,
      "id,customer_id,points_balance",
      "customer_id",
      loyaltyAccountRows.map((row) => row.customer_id),
    ),
    (row) => row.customer_id,
  );

  const bonusLedgerRows = seed.loyaltyLedgerBonus.map((entry) => ({
    clinic_id: clinic.id,
    loyalty_account_id: loyaltyAccountMap.get(customerMap.get(entry.customer_document).id).id,
    entry_type: "earn",
    points_delta: entry.points_delta,
    reason: entry.reason,
    reference_type: "seed_bonus",
    reference_id: customerMap.get(entry.customer_document).id,
    expires_at: addDays(today, 240),
    created_by: actorId,
  }));
  const existingBonusLedger = await fetchByColumn(
    "loyalty_ledger",
    clinic.id,
    "reference_type,reference_id",
    "reference_id",
    bonusLedgerRows.map((row) => row.reference_id),
    [{ column: "reference_type", operator: "eq", value: "seed_bonus" }],
  );
  stat(
    "loyalty_ledger_seed_bonus",
    await insertMissingRows({
      table: "loyalty_ledger",
      rows: bonusLedgerRows,
      existingRows: existingBonusLedger,
      keySelector: (row) => `${row.reference_type}|${row.reference_id}`,
      label: "ledger de bonus",
    }),
  );

  await updateByNote(
    "quotes",
    clinic.id,
    "[SEED TEST] quote-banho-prime",
    { status: "sent" },
    [{ column: "status", operator: "eq", value: "draft" }],
  );
  await updateByNote(
    "quotes",
    clinic.id,
    "[SEED TEST] quote-checkup-senior",
    { status: "approved" },
    [{ column: "status", operator: "neq", value: "approved" }],
  );
  await updateByNote(
    "quotes",
    clinic.id,
    "[SEED TEST] quote-plano-vacinal",
    {
      status: "rejected",
      rejection_reason: "Tutor decidiu aguardar o proximo ciclo.",
    },
    [{ column: "status", operator: "neq", value: "rejected" }],
  );
  await updateByNote(
    "quotes",
    clinic.id,
    "[SEED TEST] quote-cirurgia",
    { status: "converted" },
    [{ column: "status", operator: "neq", value: "converted" }],
  );
  await updateByNote(
    "quotes",
    clinic.id,
    "[SEED TEST] quote-fidelidade",
    { status: "sent" },
    [{ column: "status", operator: "eq", value: "draft" }],
  );
  await updateByNote(
    "quotes",
    clinic.id,
    "[SEED TEST] quote-fidelidade",
    { loyalty_discount: 30 },
    [{ column: "loyalty_discount", operator: "eq", value: 0 }],
  );

  const refreshedQuotes = buildMap(
    await fetchByColumn(
      "quotes",
      clinic.id,
      "id,notes,status,loyalty_discount",
      "notes",
      seed.quotes.map((quote) => quote.notes),
    ),
    (row) => row.notes,
  );

  const quoteShareRows = seed.quoteShares.map((share) => ({
    clinic_id: clinic.id,
    quote_id: refreshedQuotes.get(share.quote_note).id,
    channel: share.channel,
    recipient: share.recipient,
    message: share.message,
    delivery_status: share.delivery_status,
    sent_by: actorId,
  }));
  const existingQuoteShares = await fetchByColumn(
    "quote_shares",
    clinic.id,
    "quote_id,channel,recipient",
    "quote_id",
    quoteShareRows.map((row) => row.quote_id),
  );
  stat(
    "quote_shares",
    await insertMissingRows({
      table: "quote_shares",
      rows: quoteShareRows,
      existingRows: existingQuoteShares,
      keySelector: (row) => `${row.quote_id}|${row.channel}|${row.recipient}`,
      label: "compartilhamentos de orcamento",
    }),
  );

  const julianaCustomerId = customerMap.get("27043456790").id;
  const julianaAccountId = (
    await fetchByColumn("loyalty_accounts", clinic.id, "id,customer_id", "customer_id", [
      julianaCustomerId,
    ])
  )[0]?.id;
  const fidelidadeQuoteId = refreshedQuotes.get("[SEED TEST] quote-fidelidade").id;
  const rewardId = rewardMap.get("Desconto de R$ 30").id;

  const existingRedemptionLedger = await fetchByColumn(
    "loyalty_ledger",
    clinic.id,
    "reference_type,reference_id",
    "reference_id",
    [fidelidadeQuoteId],
    [{ column: "reference_type", operator: "eq", value: "seed_redemption" }],
  );
  stat(
    "loyalty_ledger_seed_redemption",
    await insertMissingRows({
      table: "loyalty_ledger",
      rows: [
        {
          clinic_id: clinic.id,
          loyalty_account_id: julianaAccountId,
          entry_type: "redeem",
          points_delta: -300,
          reason: "[SEED TEST] resgate fidelidade Juliana",
          reference_type: "seed_redemption",
          reference_id: fidelidadeQuoteId,
          created_by: actorId,
        },
      ],
      existingRows: existingRedemptionLedger,
      keySelector: (row) => `${row.reference_type}|${row.reference_id}`,
      label: "ledger de resgate",
    }),
  );

  const existingRedemptions = await fetchByColumn(
    "loyalty_redemptions",
    clinic.id,
    "quote_id,reward_id",
    "quote_id",
    [fidelidadeQuoteId],
  );
  stat(
    "loyalty_redemptions",
    await insertMissingRows({
      table: "loyalty_redemptions",
      rows: [
        {
          clinic_id: clinic.id,
          loyalty_account_id: julianaAccountId,
          quote_id: fidelidadeQuoteId,
          reward_id: rewardId,
          points_spent: 300,
          monetary_discount: 30,
          status: "applied",
          created_by: actorId,
        },
      ],
      existingRows: existingRedemptions,
      keySelector: (row) => `${row.quote_id}|${row.reward_id}`,
      label: "resgates de fidelidade",
    }),
  );

  const quoteIds = unique([...refreshedQuotes.values()].map((quote) => quote.id));
  const packageIds = unique([...packageMap.values()].map((pkg) => pkg.id));
  const packageItemsForValidation = await fetchByColumn(
    "package_items",
    clinic.id,
    "package_id,catalog_item_id",
    "package_id",
    packageIds,
  );
  const expectedPackageItemKeys = new Set(
    packageItemRows.map((row) => `${row.package_id}|${row.catalog_item_id}`),
  );
  const actualPackageItemCount = packageItemsForValidation.filter((row) =>
    expectedPackageItemKeys.has(`${row.package_id}|${row.catalog_item_id}`),
  ).length;
  const quoteItemsForValidation = await fetchByColumn(
    "quote_items",
    clinic.id,
    "quote_id,item_type,catalog_item_id,package_id,vaccination_id,quantity,unit_price,item_discount,description",
    "quote_id",
    quoteIds,
  );
  const expectedQuoteItemKeys = new Set(
    quoteItemRows.map((row) =>
      quoteItemKey({
        ...row,
        description: row._resolvedDescription,
      }),
    ),
  );
  const actualQuoteItemCount = quoteItemsForValidation.filter((row) =>
    expectedQuoteItemKeys.has(quoteItemKey(row)),
  ).length;
  const loyaltyAccountCount = (
    await fetchByColumn(
      "loyalty_accounts",
      clinic.id,
      "customer_id",
      "customer_id",
      loyaltyAccountRows.map((row) => row.customer_id),
    )
  ).length;
  const loyaltyBonusLedgerCount = (
    await fetchByColumn(
      "loyalty_ledger",
      clinic.id,
      "reference_type,reference_id",
      "reference_id",
      bonusLedgerRows.map((row) => row.reference_id),
      [{ column: "reference_type", operator: "eq", value: "seed_bonus" }],
    )
  ).length;
  const loyaltyRedemptionLedgerCount = (
    await fetchByColumn(
      "loyalty_ledger",
      clinic.id,
      "reference_type,reference_id",
      "reference_id",
      [fidelidadeQuoteId],
      [{ column: "reference_type", operator: "eq", value: "seed_redemption" }],
    )
  ).length;
  const quoteShareKeys = new Set(
    quoteShareRows.map((row) => `${row.quote_id}|${row.channel}|${row.recipient}`),
  );
  const actualQuoteShareCount = (
    await fetchByColumn(
      "quote_shares",
      clinic.id,
      "quote_id,channel,recipient",
      "quote_id",
      quoteIds,
    )
  ).filter((row) => quoteShareKeys.has(`${row.quote_id}|${row.channel}|${row.recipient}`)).length;

  const validation = {
    clinic_id: clinic.id,
    clinic_name: clinic.name,
    actor_id: actorId,
    today,
    counts: {
      catalog_items: (
        await fetchByColumn(
          "catalog_items",
          clinic.id,
          "sku",
          "sku",
          seed.catalogItems.map((item) => item.sku),
        )
      ).length,
      stock_movements: (
        await fetchByColumn(
          "stock_movements",
          clinic.id,
          "reason",
          "reason",
          seed.stockMovements.map((movement) => movement.reason),
          [{ column: "reference_type", operator: "eq", value: "seed_test" }],
        )
      ).length,
      packages: (
        await fetchByColumn(
          "packages",
          clinic.id,
          "code",
          "code",
          seed.packages.map((pkg) => pkg.code),
        )
      ).length,
      package_items: actualPackageItemCount,
      customers: (
        await fetchByColumn(
          "customers",
          clinic.id,
          "document",
          "document",
          seed.customers.map((customer) => customer.document),
        )
      ).length,
      pets: (
        await fetchByColumn("pets", clinic.id, "notes", "notes", seed.pets.map((pet) => pet.notes))
      ).length,
      customer_packages: (
        await fetchByColumn(
          "customer_packages",
          clinic.id,
          "notes",
          "notes",
          seed.customerPackages.map((item) => item.notes),
        )
      ).length,
      appointments: (
        await fetchByColumn(
          "appointments",
          clinic.id,
          "notes",
          "notes",
          seed.appointments.map((item) => item.notes),
        )
      ).length,
      appointment_clinical_notes: (
        await fetchByColumn(
          "appointment_clinical_notes",
          clinic.id,
          "note",
          "note",
          seed.appointmentClinicalNotes.map((item) => item.note),
        )
      ).length,
      vaccinations: (
        await fetchByColumn(
          "vaccinations",
          clinic.id,
          "notes",
          "notes",
          seed.vaccinations.map((item) => item.notes),
        )
      ).length,
      exam_orders: (
        await fetchByColumn(
          "exam_orders",
          clinic.id,
          "notes",
          "notes",
          seed.examOrders.map((item) => item.notes),
        )
      ).length,
      quotes: (
        await fetchByColumn(
          "quotes",
          clinic.id,
          "notes",
          "notes",
          seed.quotes.map((item) => item.notes),
        )
      ).length,
      quote_items: actualQuoteItemCount,
      loyalty_rewards: (
        await fetchByColumn(
          "loyalty_rewards",
          clinic.id,
          "name",
          "name",
          seed.loyaltyRewards.map((item) => item.name),
        )
      ).length,
      loyalty_accounts: loyaltyAccountCount,
      loyalty_ledger_seed_bonus: loyaltyBonusLedgerCount,
      loyalty_ledger_seed_redemption: loyaltyRedemptionLedgerCount,
      quote_shares: actualQuoteShareCount,
      loyalty_redemptions: (
        await fetchByColumn(
          "loyalty_redemptions",
          clinic.id,
          "quote_id,reward_id",
          "quote_id",
          [fidelidadeQuoteId],
        )
      ).filter((row) => row.reward_id === rewardId).length,
    },
    stats,
  };

  console.log(JSON.stringify(validation, null, 2));
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
