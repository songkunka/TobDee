import { apiSuccess } from "@/lib/api/response";
import { getProviderModes, getSupabasePublicEnv } from "@/lib/supabase/env";

export async function GET() {
  const modes = getProviderModes();
  return apiSuccess(
    {
      status: "ok",
      service: "tobdee",
      supabaseConfigured: getSupabasePublicEnv() !== null,
      providers: modes,
    },
    200,
    {
      isMock:
        modes.ai === "mock" ||
        modes.identity === "mock" ||
        modes.payment === "sandbox",
      mode: modes.payment === "live" ? "live" : "sandbox",
    },
  );
}
