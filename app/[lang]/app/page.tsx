import { redirect } from "next/navigation";

import TradingJournalWorkspace from "@/components/trading/TradingJournalWorkspace";
import { getTradingSupabaseConfig } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { signOutAction } from "../auth-actions";

const messages = {
  en: {
    title: "Your trading workspace",
    private: "Private account",
    signOut: "Sign out",
    signOutError: "Sign out did not complete. Please try again.",
  },
  pt: {
    title: "Seu ambiente de trading",
    private: "Conta privada",
    signOut: "Sair",
    signOutError: "Não foi possível sair. Tente novamente.",
  },
};

export default async function PrivateAppHome({ params, searchParams }: {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { lang: rawLang } = await params;
  const lang = rawLang === "pt" ? "pt" : "en";
  const text = messages[lang];
  const supabase = await createSupabaseServerClient();
  const supabaseConfig = getTradingSupabaseConfig();
  if (!supabase || !supabaseConfig) redirect(`/${lang}/login?error=setup`);

  let user = null;
  try {
    const { data, error } = await supabase.auth.getUser();
    user = error ? null : data.user;
  } catch {
    user = null;
  }
  if (!user) redirect(`/${lang}/login`);

  const query = await searchParams;
  const signOutFailed = query.error === "sign_out";

  return (
    <main className="min-h-screen bg-gradient-to-br from-sky-50 via-white to-emerald-50 px-4 py-10 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-start justify-between gap-5 rounded-3xl border border-sky-200 bg-white p-5 shadow-sm sm:p-7">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">{text.private}</p>
            <h1 className="mt-2 text-3xl font-bold text-slate-950">{text.title}</h1>
          </div>
          <form action={signOutAction}>
            <input type="hidden" name="lang" value={lang} />
            <button type="submit" className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-800 hover:bg-slate-50">{text.signOut}</button>
          </form>
        </header>
        {signOutFailed ? <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-800">{text.signOutError}</p> : null}
        <TradingJournalWorkspace lang={lang} ownerId={user.id} supabaseConfig={supabaseConfig} />
      </div>
    </main>
  );
}
