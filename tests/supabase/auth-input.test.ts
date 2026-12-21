import test from "node:test";
import assert from "node:assert/strict";

const inputModule = await import(new URL("../../lib/supabase/auth-input.ts", import.meta.url).href);
const parseAuthInput = inputModule.parseAuthInput as (
  formData: FormData,
  mode: "sign-in" | "sign-up",
) => { lang: "en" | "pt"; email: string; password: string } | null;

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

test("normalizes email and limits locale to supported values", () => {
  assert.deepEqual(
    parseAuthInput(form({ lang: "pt", email: "  Trader@Example.com ", password: "secure-pass" }), "sign-in"),
    { lang: "pt", email: "trader@example.com", password: "secure-pass" },
  );
  assert.equal(parseAuthInput(form({ lang: "fr", email: "a@b.com", password: "secure-pass" }), "sign-in")?.lang, "en");
});

test("rejects malformed email and empty password", () => {
  assert.equal(parseAuthInput(form({ email: "not-an-email", password: "password" }), "sign-in"), null);
  assert.equal(parseAuthInput(form({ email: "a@example.com", password: "" }), "sign-in"), null);
});

test("requires a longer password at signup than at sign-in", () => {
  const short = form({ email: "a@example.com", password: "short" });
  assert.notEqual(parseAuthInput(short, "sign-in"), null);
  assert.equal(parseAuthInput(short, "sign-up"), null);
});

test("builds callbacks only from a configured HTTP(S) site origin", () => {
  assert.equal(
    inputModule.resolveAuthCallbackUrl("https://www.nextool.online/base", "pt"),
    "https://www.nextool.online/pt/auth/callback",
  );
  assert.equal(inputModule.resolveAuthCallbackUrl("javascript:alert(1)", "en"), null);
  assert.equal(inputModule.resolveAuthCallbackUrl("http://www.nextool.online", "en"), null);
  assert.equal(inputModule.resolveAuthCallbackUrl("http://localhost:3000", "pt"), "http://localhost:3000/pt/auth/callback");
});
