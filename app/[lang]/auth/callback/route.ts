import { redirect } from "next/navigation";

import { createSupabaseServerClient } from "@/lib/supabase/server";

type RouteContext = { params: Promise<{ lang: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  const { lang: rawLang } = await params;
  const lang = rawLang === "pt" ? "pt" : "en";
  const code = new URL(request.url).searchParams.get("code");
  const supabase = await createSupabaseServerClient();
  if (!code || !supabase) redirect(`/${lang}/login?error=setup`);

  let failed = false;
  try {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    failed = Boolean(error);
  } catch {
    failed = true;
  }
  if (failed) redirect(`/${lang}/login?error=sign_in`);
  redirect(`/${lang}/app`);
}
