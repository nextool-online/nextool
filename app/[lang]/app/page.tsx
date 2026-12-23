import { redirect } from "next/navigation";

import TradingJournalWorkspace from "@/components/trading/TradingJournalWorkspace";
import { getTradingSupabaseConfig } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { signOutAction } from "../auth-actions";

const messages = {
  en: {
    title: "Trade journal",
    private: "NEXTOOL · TRADING",
    signOut: "Sign out",
    signOutError: "Sign out did not complete. Please try again.",
  },
  pt: {
    title: "Diário de trading",
    private: "NEXTOOL · TRADING",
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
    <main className="min-h-screen bg-slate-100 px-4 py-6 text-slate-900 sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-5 rounded-3xl border border-slate-800 bg-slate-950 p-5 text-white shadow-lg shadow-slate-900/10 sm:p-6">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.2em] text-sky-300">{text.private}</p>
            <h1 className="mt-2 text-2xl font-black text-white sm:text-3xl">{text.title}</h1>
          </div>
          <form action={signOutAction}>
            <input type="hidden" name="lang" value={lang} />
            <button type="submit" className="rounded-xl border border-white/20 px-4 py-2 text-sm font-bold text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300">{text.signOut}</button>
          </form>
        </header>
        {signOutFailed ? <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-800">{text.signOutError}</p> : null}
        <TradingJournalWorkspace lang={lang} ownerId={user.id} supabaseConfig={supabaseConfig} />
      </div>
    </main>
  );
}
