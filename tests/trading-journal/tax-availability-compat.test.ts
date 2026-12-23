import assert from "node:assert/strict";
import test from "node:test";

const compatModule = await import(new URL("../../lib/trading-journal/tax-availability-compat.ts", import.meta.url).href);
const loadTicketPageWithTaxAvailabilityFallback = compatModule.loadTicketPageWithTaxAvailabilityFallback as <T extends Record<string, unknown>>(
  select: (includeTaxAvailability: boolean) => PromiseLike<{ data: T[] | null; error: { code?: string; message?: string; details?: string; hint?: string } | null }>,
  knownTaxAvailabilityColumn: boolean | null,
) => Promise<{ rows: Array<T & { taxes_available: boolean }>; taxAvailabilityColumnExists: boolean }>;

test("retries legacy ticket query when taxes_available is missing", async () => {
  const calls: boolean[] = [];
  const result = await loadTicketPageWithTaxAvailabilityFallback(
    async (includeTaxAvailability) => {
      calls.push(includeTaxAvailability);
      if (includeTaxAvailability) {
        return {
          data: null,
          error: {
            code: "42703",
            message: "column trading_journal_tickets.taxes_available does not exist",
          },
        };
      }
      return { data: [{ source_record_id: "synthetic-1" }], error: null };
    },
    null,
  );

  assert.deepEqual(calls, [true, false]);
  assert.equal(result.taxAvailabilityColumnExists, false);
  assert.deepEqual(result.rows, [{ source_record_id: "synthetic-1", taxes_available: false }]);
});

test("keeps recorded tax availability when the modern query succeeds", async () => {
  const calls: boolean[] = [];
  const result = await loadTicketPageWithTaxAvailabilityFallback(
    async (includeTaxAvailability) => {
      calls.push(includeTaxAvailability);
      return { data: [{ source_record_id: "synthetic-2", taxes_available: true }], error: null };
    },
    null,
  );

  assert.deepEqual(calls, [true]);
  assert.equal(result.taxAvailabilityColumnExists, true);
  assert.deepEqual(result.rows, [{ source_record_id: "synthetic-2", taxes_available: true }]);
});

test("does not hide unrelated database errors behind a legacy retry", async () => {
  const databaseError = { code: "42501", message: "permission denied" };
  const calls: boolean[] = [];

  await assert.rejects(
    loadTicketPageWithTaxAvailabilityFallback(
      async (includeTaxAvailability) => {
        calls.push(includeTaxAvailability);
        return { data: null, error: databaseError };
      },
      null,
    ),
    (error) => error === databaseError,
  );
  assert.deepEqual(calls, [true]);
});

test("reuses known legacy schema mode on subsequent ticket pages", async () => {
  const calls: boolean[] = [];
  const result = await loadTicketPageWithTaxAvailabilityFallback(
    async (includeTaxAvailability) => {
      calls.push(includeTaxAvailability);
      return { data: [{ source_record_id: "synthetic-3" }], error: null };
    },
    false,
  );

  assert.deepEqual(calls, [false]);
  assert.equal(result.taxAvailabilityColumnExists, false);
  assert.deepEqual(result.rows, [{ source_record_id: "synthetic-3", taxes_available: false }]);
});
