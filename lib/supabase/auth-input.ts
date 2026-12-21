export type AuthLanguage = "en" | "pt";
export type AuthMode = "sign-in" | "sign-up";
export type AuthInput = {
  lang: AuthLanguage;
  email: string;
  password: string;
};

export function resolveAuthCallbackUrl(siteUrl: string, lang: AuthLanguage): string | null {
  try {
    const parsedUrl = new URL(siteUrl);
    const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
    const secureProtocol =
      parsedUrl.protocol === "https:" ||
      (parsedUrl.protocol === "http:" && localHosts.has(parsedUrl.hostname));
    if (!secureProtocol || parsedUrl.username || parsedUrl.password) {
      return null;
    }
    return new URL(`/${lang}/auth/callback`, parsedUrl.origin).toString();
  } catch {
    return null;
  }
}
export function parseAuthInput(formData: FormData, mode: AuthMode): AuthInput | null {
  const rawEmail = formData.get("email");
  const rawPassword = formData.get("password");
  const rawLanguage = formData.get("lang");

  if (typeof rawEmail !== "string" || typeof rawPassword !== "string") return null;

  const email = rawEmail.trim().toLowerCase();
  const password = rawPassword;
  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email) ||
    password.length === 0 ||
    password.length > 1024 ||
    (mode === "sign-up" && password.length < 8)
  ) {
    return null;
  }

  return {
    lang: rawLanguage === "pt" ? "pt" : "en",
    email,
    password,
  };
}
