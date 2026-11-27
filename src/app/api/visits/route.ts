import { listVisits, saveVisit, VisitError } from "@/lib/db";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ visits: listVisits() });
}

/** Saves a visit the ASHA has confirmed. Safe to retry: the same id is only saved once. */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body must be JSON." }, { status: 400 });
  }
  const input = body as Parameters<typeof saveVisit>[0] & { confirmed?: boolean };
  if (!input || typeof input !== "object" || !input.fields) return Response.json({ error: "Missing visit fields." }, { status: 400 });
  if (input.confirmed !== true) return Response.json({ error: "A visit is saved only after it is confirmed." }, { status: 400 });
  try {
    const { visit, duplicate } = saveVisit(input);
    return Response.json({ visit, duplicate }, { status: duplicate ? 200 : 201 });
  } catch (error) {
    if (error instanceof VisitError) return Response.json({ error: error.message }, { status: 422 });
    throw error;
  }
}
