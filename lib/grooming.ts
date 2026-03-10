export type GroomingServiceKind = "bath" | "trim";
export type GroomingServiceMode = "bath" | "trim" | "bath_trim";

export interface GroomingServiceSelection {
  kind: GroomingServiceKind;
  catalogItemId: string;
  label: string;
  unitPrice: number;
}

export interface GroomingServiceMeta {
  mode: GroomingServiceMode;
  selections: GroomingServiceSelection[];
  total: number;
}

export interface GroomingAppointmentFields {
  grooming_service_mode?: string | null;
  grooming_bath_catalog_item_id?: string | null;
  grooming_bath_label?: string | null;
  grooming_bath_price?: number | string | null;
  grooming_trim_catalog_item_id?: string | null;
  grooming_trim_label?: string | null;
  grooming_trim_price?: number | string | null;
}

export interface ParsedGroomingNotes {
  meta: GroomingServiceMeta | null;
  freeformNotes: string;
}

const GROOMING_META_PREFIX = "[[covet:grooming]]";

function normalizeMoney(value: number) {
  return Math.round(value * 100) / 100;
}

function normalizeSelection(value: unknown): GroomingServiceSelection | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const candidate = value as {
    kind?: string;
    catalogItemId?: string;
    label?: string;
    unitPrice?: number | string;
  };

  const kind = candidate.kind === "bath" ? "bath" : candidate.kind === "trim" ? "trim" : null;
  const catalogItemId = candidate.catalogItemId?.trim();
  const label = candidate.label?.trim();
  const parsedPrice =
    typeof candidate.unitPrice === "number"
      ? candidate.unitPrice
      : typeof candidate.unitPrice === "string"
        ? Number(candidate.unitPrice)
        : Number.NaN;

  if (!kind || !catalogItemId || !label || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
    return null;
  }

  return {
    kind,
    catalogItemId,
    label,
    unitPrice: normalizeMoney(parsedPrice)
  };
}

function normalizeMode(value: string | null | undefined): GroomingServiceMode {
  if (value === "bath") return "bath";
  if (value === "trim") return "trim";
  return "bath_trim";
}

function normalizeModeOrNull(value: string | null | undefined): GroomingServiceMode | null {
  if (value === "bath") return "bath";
  if (value === "trim") return "trim";
  if (value === "bath_trim") return "bath_trim";
  return null;
}

function normalizeMeta(value: unknown): GroomingServiceMeta | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const candidate = value as {
    mode?: string;
    selections?: unknown[];
  };
  const selections = Array.isArray(candidate.selections)
    ? candidate.selections
        .map((item) => normalizeSelection(item))
        .filter((item): item is GroomingServiceSelection => Boolean(item))
    : [];

  if (selections.length === 0) {
    return null;
  }

  return {
    mode: normalizeMode(candidate.mode),
    selections,
    total: normalizeMoney(selections.reduce((sum, item) => sum + item.unitPrice, 0))
  };
}

function buildStructuredSelection(
  kind: GroomingServiceKind,
  catalogItemId: string | null | undefined,
  label: string | null | undefined,
  unitPrice: number | string | null | undefined
) {
  return normalizeSelection({
    kind,
    catalogItemId,
    label,
    unitPrice
  });
}

export function buildGroomingMeta(
  mode: GroomingServiceMode,
  selections: GroomingServiceSelection[]
) {
  const normalizedSelections = selections
    .map((selection) => normalizeSelection(selection))
    .filter((selection): selection is GroomingServiceSelection => Boolean(selection));

  return {
    mode,
    selections: normalizedSelections,
    total: normalizeMoney(
      normalizedSelections.reduce((sum, selection) => sum + selection.unitPrice, 0)
    )
  } satisfies GroomingServiceMeta;
}

export function buildStructuredGroomingPayload(
  meta: GroomingServiceMeta | null | undefined
): Required<GroomingAppointmentFields> {
  const hasSelections = Boolean(meta && meta.selections.length > 0);
  const bathSelection = meta?.selections.find((selection) => selection.kind === "bath") ?? null;
  const trimSelection = meta?.selections.find((selection) => selection.kind === "trim") ?? null;

  return {
    grooming_service_mode: hasSelections ? meta?.mode ?? null : null,
    grooming_bath_catalog_item_id: bathSelection?.catalogItemId ?? null,
    grooming_bath_label: bathSelection?.label ?? null,
    grooming_bath_price: bathSelection ? normalizeMoney(bathSelection.unitPrice) : null,
    grooming_trim_catalog_item_id: trimSelection?.catalogItemId ?? null,
    grooming_trim_label: trimSelection?.label ?? null,
    grooming_trim_price: trimSelection ? normalizeMoney(trimSelection.unitPrice) : null
  };
}

export function parseStructuredGroomingFields(
  value: GroomingAppointmentFields | null | undefined
): GroomingServiceMeta | null {
  const mode = normalizeModeOrNull(value?.grooming_service_mode);
  if (!mode) {
    return null;
  }

  const bathSelection = buildStructuredSelection(
    "bath",
    value?.grooming_bath_catalog_item_id,
    value?.grooming_bath_label,
    value?.grooming_bath_price
  );
  const trimSelection = buildStructuredSelection(
    "trim",
    value?.grooming_trim_catalog_item_id,
    value?.grooming_trim_label,
    value?.grooming_trim_price
  );

  const selections: GroomingServiceSelection[] = [];

  if (mode === "bath" || mode === "bath_trim") {
    if (!bathSelection) {
      return null;
    }
    selections.push(bathSelection);
  }

  if (mode === "trim" || mode === "bath_trim") {
    if (!trimSelection) {
      return null;
    }
    selections.push(trimSelection);
  }

  return buildGroomingMeta(mode, selections);
}

export function serializeGroomingNotes(
  meta: GroomingServiceMeta | null,
  freeformNotes: string | null | undefined
) {
  const normalizedNotes = freeformNotes?.trim() ?? "";
  if (!meta || meta.selections.length === 0) {
    return normalizedNotes;
  }

  const payload = JSON.stringify({
    mode: meta.mode,
    selections: meta.selections.map((selection) => ({
      kind: selection.kind,
      catalogItemId: selection.catalogItemId,
      label: selection.label,
      unitPrice: normalizeMoney(selection.unitPrice)
    }))
  });

  return normalizedNotes
    ? `${GROOMING_META_PREFIX}${payload}\n${normalizedNotes}`
    : `${GROOMING_META_PREFIX}${payload}`;
}

export function parseGroomingNotes(value: string | null | undefined): ParsedGroomingNotes {
  const raw = value?.trim() ?? "";
  if (!raw) {
    return {
      meta: null,
      freeformNotes: ""
    };
  }

  const [firstLine, ...otherLines] = raw.split(/\r?\n/);
  if (!firstLine.startsWith(GROOMING_META_PREFIX)) {
    return {
      meta: null,
      freeformNotes: raw
    };
  }

  const payload = firstLine.slice(GROOMING_META_PREFIX.length);
  try {
    const parsed = JSON.parse(payload) as unknown;
    return {
      meta: normalizeMeta(parsed),
      freeformNotes: otherLines.join("\n").trim()
    };
  } catch {
    return {
      meta: null,
      freeformNotes: raw
    };
  }
}

export function parseGroomingRecord(
  fields: GroomingAppointmentFields | null | undefined,
  notes: string | null | undefined
): ParsedGroomingNotes {
  const legacy = parseGroomingNotes(notes);
  const structuredMeta = parseStructuredGroomingFields(fields);

  return {
    meta: structuredMeta ?? legacy.meta,
    freeformNotes: legacy.freeformNotes
  };
}

export function groomingModeLabel(mode: GroomingServiceMode) {
  if (mode === "bath") return "Banho";
  if (mode === "trim") return "Tosa";
  return "Banho e Tosa";
}

export function groomingServiceKindLabel(kind: GroomingServiceKind) {
  return kind === "bath" ? "Banho" : "Tosa";
}
