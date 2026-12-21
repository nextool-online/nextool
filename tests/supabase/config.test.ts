import test from "node:test";
import assert from "node:assert/strict";

const configModule = await import(new URL("../../lib/supabase/config.ts", import.meta.url).href);
const resolveSupabaseConfig = configModule.resolveSupabaseConfig as (
  env: Record<string, string | undefined>,
) => { url: string; key: string } | null;
const resolveTradingSupabaseConfig = configModule.resolveTradingSupabaseConfig as (
  env: Record<string, string | undefined>,
) => { url: string; key: string } | null;

const base = { SUPABASE_URL: "https://project.supabase.co" };

test("prefers trading-specific credentials over shared app credentials", () => {
  assert.deepEqual(
    resolveSupabaseConfig({
      TRADING_SUPABASE_URL: "https://trading-project.supabase.co",
      TRADING_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_trading",
      SUPABASE_URL: "https://existing-fit-project.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fit",
    }),
    { url: "https://trading-project.supabase.co", key: "sb_publishable_trading" },
  );
});

test("does not mix trading URL with shared app credentials", () => {
  assert.equal(
    resolveSupabaseConfig({
      TRADING_SUPABASE_URL: "https://trading-project.supabase.co",
      SUPABASE_URL: "https://existing-fit-project.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fit",
    }),
    null,
  );
});

test("accepts a server-only publishable key and Supabase URL", () => {
  assert.deepEqual(
    resolveSupabaseConfig({ ...base, SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test" }),
    { url: "https://project.supabase.co", key: "sb_publishable_test" },
  );
});

test("does not fall back to a service-role environment variable", () => {
  assert.equal(resolveSupabaseConfig({ ...base, SUPABASE_SERVICE_ROLE_KEY: "service-role-secret" }), null);
});

test("rejects a service-role key even if misassigned to the publishable variable", () => {
  const payload = Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url");
  const serviceRoleJwt = `header.${payload}.signature`;
  assert.equal(resolveSupabaseConfig({ ...base, SUPABASE_PUBLISHABLE_KEY: serviceRoleJwt }), null);
  assert.equal(resolveSupabaseConfig({ ...base, SUPABASE_PUBLISHABLE_KEY: "sb_secret_test" }), null);
});

test("rejects malformed or non-HTTP Supabase URLs", () => {
  assert.equal(resolveSupabaseConfig({ SUPABASE_URL: "not-a-url", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test" }), null);
  assert.equal(resolveSupabaseConfig({ SUPABASE_URL: "ftp://project.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test" }), null);
  assert.equal(resolveSupabaseConfig({ SUPABASE_URL: "http://api.example.com", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test" }), null);
  assert.equal(resolveSupabaseConfig({ SUPABASE_URL: "http://localhost:54321", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test" })?.url, "http://localhost:54321");
});

test("Trading routes never fall back to the shared Fit Supabase project", () => {
  assert.equal(
    resolveTradingSupabaseConfig({
      SUPABASE_URL: "https://existing-fit-project.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fit",
    }),
    null,
  );
});
