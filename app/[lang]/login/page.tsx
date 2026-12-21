import Link from "next/link";
import { redirect } from "next/navigation";

import { signInAction } from "../auth-actions";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type PageProps = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ error?: string; message?: string }>;
};

const messages = {
  en: {
    title: "Sign in to NexTool",
    intro: "Your private workspace for trading tools and records.",
    email: "Email",
    password: "Password",
    submit: "Sign in",
    signup: "Create an account",
    noAccount: "New to NexTool?",
    errors: {
      invalid: "Enter a valid email and password.",
      setup: "Authentication is not configured for this environment yet.",
      sign_in: "We could not sign you in. Check your details and try again.",
    } as Record<string, string>,
    messages: { check_email: "Check your email to confirm your account.", signed_out: "You are signed out." } as Record<string, string>,
  },
  pt: {
    title: "Entre na NexTool",
    intro: "Seu ambiente privado para ferramentas e registros de trading.",
    email: "E-mail",
    password: "Senha",
    submit: "Entrar",
    signup: "Criar conta",
    noAccount: "Ainda não tem uma conta?",
    errors: {
      invalid: "Informe um e-mail válido e uma senha.",
      setup: "A autenticação ainda não foi configurada neste ambiente.",
      sign_in: "Não foi possível entrar. Confira os dados e tente novamente.",
    } as Record<string, string>,
    messages: { check_email: "Confira seu e-mail para confirmar a conta.", signed_out: "Você saiu da conta." } as Record<string, string>,
  },
};

export default async function LoginPage({ params, searchParams }: PageProps) {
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
      // Let the user reach the sign-in form if the auth service is temporarily unavailable.
    }
  }
  if (existingUser) redirect(`/${lang}/app`);

  const authReady = Boolean(supabase);
  const query = await searchParams;
  const error = typeof query.error === "string" ? text.errors[query.error] : undefined;
  const message = typeof query.message === "string" ? text.messages[query.message] : undefined;

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-lg items-center px-4 py-12">
      <section className="w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-emerald-700">NexTool</p>
        <h1 className="text-3xl font-bold text-slate-950">{text.title}</h1>
        <p className="mt-2 text-slate-600">{text.intro}</p>
        {error ? <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
        {message ? <p role="status" className="mt-5 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p> : null}
        {!authReady && query.error !== "setup" ? <p role="alert" className="mt-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{text.errors.setup}</p> : null}
        <form action={signInAction} className="mt-6 space-y-4">
          <input type="hidden" name="lang" value={lang} />
          <label className="block text-sm font-medium text-slate-800">
            {text.email}
            <input name="email" type="email" autoComplete="email" required maxLength={254} disabled={!authReady} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-base disabled:bg-slate-100" />
          </label>
          <label className="block text-sm font-medium text-slate-800">
            {text.password}
            <input name="password" type="password" autoComplete="current-password" required maxLength={1024} disabled={!authReady} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-base disabled:bg-slate-100" />
          </label>
          <button type="submit" disabled={!authReady} className="w-full rounded-lg bg-emerald-700 px-4 py-3 font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">{text.submit}</button>
        </form>
        <p className="mt-6 text-sm text-slate-600">
          {text.noAccount} <Link className="font-semibold text-emerald-800 underline" href={`/${lang}/signup`}>{text.signup}</Link>
        </p>
      </section>
    </main>
  );
}
