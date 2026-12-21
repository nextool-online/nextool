import { redirect } from "next/navigation";
import { signOutAction } from "../auth-actions";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const messages = {
  en: {
    title: "Your trading workspace",
    private: "Private account",
    intro: "Your account is authenticated. Trading records are not connected or stored yet.",
    next: "Next: define and add your trading accounts, then connect the reviewed import flow.",
    signOut: "Sign out",
    signOutError: "Sign out did not complete. Please try again.",
  },
  pt: {
    title: "Seu ambiente de trading",
    private: "Conta privada",
    intro: "Sua conta está autenticada. Os registros de trading ainda não estão conectados nem armazenados.",
    next: "Próximo: definir e cadastrar suas contas de trading; depois, conectar o fluxo de importação revisada.",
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
  if (!supabase) redirect(`/${lang}/login?error=setup`);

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
    <main className="mx-auto max-w-5xl px-4 py-12">
      <header className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">{text.private}</p>
          <h1 className="mt-2 text-3xl font-bold text-slate-950">{text.title}</h1>
          <p className="mt-2 text-slate-600">{user?.email}</p>
        </div>
        <form action={signOutAction}>
          <input type="hidden" name="lang" value={lang} />
          <button type="submit" className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-800 hover:bg-slate-50">{text.signOut}</button>
        </form>
      </header>
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {signOutFailed ? <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{text.signOutError}</p> : null}
        <p className="text-slate-800">{text.intro}</p>
        <p className="mt-3 text-sm text-slate-600">{text.next}</p>
      </section>
    </main>
  );
}
