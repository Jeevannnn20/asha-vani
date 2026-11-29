import { todayIST } from "@/lib/dates";
import { storageIsTemporary } from "@/lib/db";
import { ASHA } from "@/lib/seed";

export const dynamic = "force-dynamic";

/** Tells the app which engines are switched on. Keys themselves never leave the server. */
export function GET() {
  return Response.json({
    sarvam: Boolean(process.env.SARVAM_API_KEY),
    // true on hosts with no permanent disk: saved visits reset from time to time
    temporaryStorage: storageIsTemporary(),
    asha: ASHA,
    today: todayIST(),
  });
}
