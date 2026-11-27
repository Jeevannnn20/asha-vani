import { listBeneficiaries } from "@/lib/db";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ beneficiaries: listBeneficiaries() });
}
