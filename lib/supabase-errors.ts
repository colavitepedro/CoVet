interface SupabaseLikeError {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
}

function normalizeErrorText(error: SupabaseLikeError | null | undefined) {
  return [error?.message, error?.details, error?.hint]
    .filter((value): value is string => Boolean(value))
    .join(" ")
    .toLowerCase();
}

export function isMissingColumnError(
  error: SupabaseLikeError | null | undefined,
  columns?: string[]
) {
  if (!error) {
    return false;
  }

  if (error.code === "42703" || error.code === "PGRST204") {
    return true;
  }

  const haystack = normalizeErrorText(error);
  const isMissingByMessage =
    (haystack.includes("column") && haystack.includes("does not exist")) ||
    (haystack.includes("could not find") && haystack.includes("column"));
  if (!isMissingByMessage) {
    return false;
  }

  if (!columns || columns.length === 0) {
    return true;
  }

  return columns.some((column) => haystack.includes(column.toLowerCase()));
}

export function isMissingRelationError(
  error: SupabaseLikeError | null | undefined,
  relations?: string[]
) {
  if (!error) {
    return false;
  }

  if (error.code === "42P01") {
    return true;
  }

  const haystack = normalizeErrorText(error);
  if (!haystack.includes("relation") || !haystack.includes("does not exist")) {
    return false;
  }

  if (!relations || relations.length === 0) {
    return true;
  }

  return relations.some((relation) => haystack.includes(relation.toLowerCase()));
}

export function isMissingFunctionError(
  error: SupabaseLikeError | null | undefined,
  functions?: string[]
) {
  if (!error) {
    return false;
  }

  if (error.code === "42883") {
    return true;
  }

  const haystack = normalizeErrorText(error);
  if (!haystack.includes("function") || !haystack.includes("does not exist")) {
    return false;
  }

  if (!functions || functions.length === 0) {
    return true;
  }

  return functions.some((fn) => haystack.includes(fn.toLowerCase()));
}
