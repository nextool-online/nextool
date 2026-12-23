type DatabaseError = {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
};

type QueryResult<T> = {
  data: T[] | null;
  error: DatabaseError | null;
};

export type TaxAvailabilityPage<T> = {
  rows: Array<T & { taxes_available: boolean }>;
  taxAvailabilityColumnExists: boolean;
};

function isMissingTaxAvailabilityColumn(error: DatabaseError) {
  const text = `${error.message ?? ""} ${error.details ?? ""} ${error.hint ?? ""}`.toLowerCase();
  return text.includes("taxes_available") && (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    /does not exist|could not find|unknown column|not found/.test(text)
  );
}

/**
 * Reads a ticket page from both the original manual-import schema and the newer
 * schema that records whether MT4 supplied taxes. Other database errors are not
 * hidden or retried with a weaker query.
 */
export async function loadTicketPageWithTaxAvailabilityFallback<T extends Record<string, unknown>>(
  select: (includeTaxAvailability: boolean) => PromiseLike<QueryResult<T>>,
  knownTaxAvailabilityColumn: boolean | null,
): Promise<TaxAvailabilityPage<T>> {
  const includeTaxAvailability = knownTaxAvailabilityColumn !== false;
  let result = await select(includeTaxAvailability);
  let taxAvailabilityColumnExists = includeTaxAvailability;

  if (result.error && includeTaxAvailability && isMissingTaxAvailabilityColumn(result.error)) {
    result = await select(false);
    taxAvailabilityColumnExists = false;
  }
  if (result.error) throw result.error;

  const rows = (result.data ?? []).map((row) => ({
    ...row,
    taxes_available: taxAvailabilityColumnExists ? row.taxes_available === true : false,
  }));
  return { rows, taxAvailabilityColumnExists };
}
