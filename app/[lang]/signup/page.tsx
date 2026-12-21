import Link from "next/link";
import { redirect } from "next/navigation";

import { signUpAction } from "../auth-actions";
import { resolveAuthCallbackUrl } from "@/lib/supabase/auth-input";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type PageProps = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ error?: string }>;
};

const messages = {
  en: {
    title: "Create your NexTool account",
    intro: "One login for your trading tools and personal workspace.",
    email: "Email",
    password: "Password (at least 8 characters)",
    submit: "Create account",
    existing: "Already have an account?",
    signIn: "Sign in",
    errors: {
      invalid: "Enter a valid email and a password of at least 8 characters.",
      setup: "Authentication or the email callback URL is not configured for this environment yet.",
      sign_up: "We could not create the account. Try again or sign in if you already registered.",
    } as Record<string, string>,
  },
  pt: {
    title: "Crie sua conta NexTool",
    intro: "Um login para suas ferramentas de trading e seu ambiente pessoal.",
    email: "E-mail",
    password: "Senha (mínimo de 8 caracteres)",
    submit: "Criar conta",
    existing: "Já tem uma conta?",
    signIn: "Entrar",
    errors: {
      invalid: "Informe um e-mail válido e uma senha com pelo menos 8 caracteres.",
      setup: "A autenticação ou a URL de confirmação ainda não foi configurada neste ambiente.",
      sign_up: "Não foi possível criar a conta. Tente novamente ou entre se já tiver se cadastrado.",
    } as Record<string, string>,
  },
};

export default async function SignUpPage({ params, searchParams }: PageProps) {
  const { lang: rawLang } = await params;
  const lang = rawLang === "pt" ? "pt" : "en";
  const text = messages[lang];
  const supabase = await createSupabaseServerClient();
  let existingUser = false;
  if (supabase) {
    try {
      const { data } = await supabase.auth.getUser();
      existingUser = Boolean(data.user);
    } catch {
      // Keep the signup form available during temporary auth-service issues.
    }
  }
  if (existingUser) redirect(`/${lang}/app`);

  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const siteUrl = configuredSiteUrl || (process.env.NODE_ENV === "production" ? "" : "http://localhost:3000");
  const authReady = Boolean(supabase && resolveAuthCallbackUrl(siteUrl, lang));
  const query = await searchParams;
  const error = typeof query.error === "string" ? text.errors[query.error] : undefined;

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-lg items-center px-4 py-12">
      <section className="w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-emerald-700">NexTool</p>
        <h1 className="text-3xl font-bold text-slate-950">{text.title}</h1>
        <p className="mt-2 text-slate-600">{text.intro}</p>
        {error ? <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
        {!authReady && query.error !== "setup" ? <p role="alert" className="mt-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{text.errors.setup}</p> : null}
        <form action={signUpAction} className="mt-6 space-y-4">
          <input type="hidden" name="lang" value={lang} />
          <label className="block text-sm font-medium text-slate-800">
            {text.email}
            <input name="email" type="email" autoComplete="email" required maxLength={254} disabled={!authReady} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-base disabled:bg-slate-100" />
          </label>
          <label className="block text-sm font-medium text-slate-800">
            {text.password}
            <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={1024} disabled={!authReady} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-base disabled:bg-slate-100" />
          </label>
          <button type="submit" disabled={!authReady} className="w-full rounded-lg bg-emerald-700 px-4 py-3 font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">{text.submit}</button>
        </form>
        <p className="mt-6 text-sm text-slate-600">
          {text.existing} <Link className="font-semibold text-emerald-800 underline" href={`/${lang}/login`}>{text.signIn}</Link>
        </p>
      </section>
    </main>
  );
}
