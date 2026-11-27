import { todayIST } from "@/lib/dates";
import { ASHA } from "@/lib/seed";

export const dynamic = "force-dynamic";

/** Tells the app which engines are switched on. Keys themselves never leave the server. */
export function GET() {
  return Response.json({
    sarvam: Boolean(process.env.SARVAM_API_KEY),
    asha: ASHA,
    today: todayIST(),
  });
}
