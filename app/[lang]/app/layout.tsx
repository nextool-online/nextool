import { redirect } from "next/navigation";

import { createSupabaseServerClient } from "@/lib/supabase/server";

type ProtectedLayoutProps = {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
};

export default async function PrivateAppLayout({ children, params }: ProtectedLayoutProps) {
  const { lang: rawLang } = await params;
  const lang = rawLang === "pt" ? "pt" : "en";
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect(`/${lang}/login?error=setup`);

  let authenticated = false;
  try {
    const { data, error } = await supabase.auth.getUser();
    authenticated = Boolean(data.user) && !error;
  } catch {
    authenticated = false;
  }
  if (!authenticated) redirect(`/${lang}/login`);

  return <>{children}</>;
}
