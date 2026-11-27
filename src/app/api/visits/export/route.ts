import { listVisits } from "@/lib/db";
import { REASON_TEXT } from "@/lib/rules";
import { DANGER_LABEL, fieldValue } from "@/lib/speech-text";
import { DANGER_SIGNS } from "@/lib/types";

export const dynamic = "force-dynamic";

const cell = (value: string | number | null) => `"${String(value ?? "").replace(/"/g, '""')}"`;

/** The register as a spreadsheet, in the same columns as the paper register. */
export function GET() {
  const header = ["क्र.", "तारीख", "नाम", "पति का नाम", "गांव", "महीना", "बीपी", "वज़न (किलो)", "हीमोग्लोबिन", "आयरन की गोली", "टीटी", "खतरे के लक्षण", "जोखिम", "अगली विज़िट"];
  const rows = listVisits().map((v, i) => [
    i + 1,
    v.visitDate,
    v.nameHi,
    v.husbandHi,
    v.villageHi,
    v.months,
    `${v.bpSys}/${v.bpDia}`,
    v.weightKg,
    v.hb,
    v.iron ? "हाँ" : "नहीं",
    fieldValue("td", v)?.hi ?? "",
    DANGER_SIGNS.filter((s) => v.danger[s]).map((s) => DANGER_LABEL[s].hi).join(", "),
    v.risk.level === "normal" ? "सामान्य" : `${v.risk.level === "refer_today" ? "आज ही रेफर" : "हाई रिस्क"}: ${v.risk.reasons.map((r) => REASON_TEXT[r].hi).join(", ")}`,
    v.nextVisitDate,
  ]);
  // the byte-order mark makes Excel read the Hindi correctly
  const csv = String.fromCharCode(0xfeff) + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="asha-vani-register.csv"',
    },
  });
}
