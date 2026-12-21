"use server";

import { redirect } from "next/navigation";

import { parseAuthInput, resolveAuthCallbackUrl, type AuthLanguage } from "@/lib/supabase/auth-input";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function formLanguage(formData: FormData): AuthLanguage {
  return formData.get("lang") === "pt" ? "pt" : "en";
}

function configuredSiteUrl() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured;
  return process.env.NODE_ENV === "production" ? null : "http://localhost:3000";
}

export async function signInAction(formData: FormData) {
  const lang = formLanguage(formData);
  const input = parseAuthInput(formData, "sign-in");
  if (!input) redirect(`/${lang}/login?error=invalid`);

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect(`/${lang}/login?error=setup`);

  let failed = false;
  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: input.email,
      password: input.password,
    });
    failed = Boolean(error);
  } catch {
    failed = true;
  }
  if (failed) redirect(`/${lang}/login?error=sign_in`);
  redirect(`/${lang}/app`);
}

export async function signUpAction(formData: FormData) {
  const lang = formLanguage(formData);
  const input = parseAuthInput(formData, "sign-up");
  if (!input) redirect(`/${lang}/signup?error=invalid`);

  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect(`/${lang}/signup?error=setup`);

  const siteUrl = configuredSiteUrl();
  const emailRedirectTo = siteUrl ? resolveAuthCallbackUrl(siteUrl, lang) : null;
  if (!emailRedirectTo) redirect(`/${lang}/signup?error=setup`);

  let hasSession = false;
  let failed = false;
  try {
    const { data, error } = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: { emailRedirectTo },
    });
    failed = Boolean(error);
    hasSession = Boolean(data.session);
  } catch {
    failed = true;
  }

  if (failed) redirect(`/${lang}/signup?error=sign_up`);
  if (hasSession) redirect(`/${lang}/app`);
  redirect(`/${lang}/login?message=check_email`);
}

export async function signOutAction(formData: FormData) {
  const lang = formLanguage(formData);
  const supabase = await createSupabaseServerClient();
  let failed = false;
  if (supabase) {
    try {
      const { error } = await supabase.auth.signOut();
      failed = Boolean(error);
    } catch {
      failed = true;
    }
  } else {
    failed = true;
  }
  if (failed) redirect(`/${lang}/app?error=sign_out`);
  redirect(`/${lang}/login?message=signed_out`);
}
