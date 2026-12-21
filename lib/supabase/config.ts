import { Buffer } from "node:buffer";

export type SupabasePublicConfig = {
  url: string;
  key: string;
};

export function resolveSupabaseConfig(
  env: Record<string, string | undefined>,
): SupabasePublicConfig | null {
  const hasTradingConfig = Boolean(
    env.TRADING_SUPABASE_URL || env.TRADING_SUPABASE_PUBLISHABLE_KEY,
  );
  const rawUrl = hasTradingConfig
    ? env.TRADING_SUPABASE_URL
    : env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
  const key = hasTradingConfig
    ? env.TRADING_SUPABASE_PUBLISHABLE_KEY
    : env.SUPABASE_PUBLISHABLE_KEY ??
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      env.SUPABASE_ANON_KEY ??
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!rawUrl?.trim() || !key?.trim()) return null;

  const normalizedKey = key.trim();
  if (normalizedKey.startsWith("sb_secret_")) return null;

  const tokenParts = normalizedKey.split(".");
  if (tokenParts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(tokenParts[1], "base64url").toString("utf8")) as {
        role?: unknown;
      };
      if (payload.role === "service_role") return null;
    } catch {
      // Publishable keys can be opaque; malformed JWT-shaped keys are left to Supabase to reject.
    }
  }

  try {
    const parsedUrl = new URL(rawUrl.trim());
    const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
    const secureProtocol =
      parsedUrl.protocol === "https:" ||
      (parsedUrl.protocol === "http:" && localHosts.has(parsedUrl.hostname));
    if (!secureProtocol || parsedUrl.username || parsedUrl.password) {
      return null;
    }

    return { url: parsedUrl.origin, key: key.trim() };
  } catch {
    return null;
  }
}

export function resolveTradingSupabaseConfig(
  env: Record<string, string | undefined>,
): SupabasePublicConfig | null {
  return resolveSupabaseConfig({
    TRADING_SUPABASE_URL: env.TRADING_SUPABASE_URL,
    TRADING_SUPABASE_PUBLISHABLE_KEY: env.TRADING_SUPABASE_PUBLISHABLE_KEY,
  });
}

export function getTradingSupabaseConfig(): SupabasePublicConfig | null {
  return resolveTradingSupabaseConfig(process.env);
}

export function getSupabaseConfig(): SupabasePublicConfig | null {
  return resolveSupabaseConfig(process.env);
}
