import { createBrowserClient } from "@supabase/ssr";

import type { SupabasePublicConfig } from "./config";

export function createTradingBrowserClient(config: SupabasePublicConfig) {
  return createBrowserClient(config.url, config.key);
}
