import { pilotConfig } from "@/lib/pilot-config";
import { withPilotStore } from "@/lib/pilot-store";
import { publicAssertionKey } from "@/lib/workshop-assertion";

/** The public half of the key that signs Habit Goblin's notes, for Adepthood to check them with. */
export async function GET() {
  const config = pilotConfig("habit");
  if (!config) return new Response(null, { status: 404 });
  try {
    const key = withPilotStore(config.path, publicAssertionKey);
    return Response.json({ keys: [key] }, { headers: { "Cache-Control": "public, max-age=300" } });
  } catch {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
