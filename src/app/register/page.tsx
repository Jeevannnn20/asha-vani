"use client";

import { useEffect, useState } from "react";
import { T } from "@/components/gloss";
import { DownloadIcon, PrintIcon } from "@/components/icons";
import { Shell } from "@/components/shell";
import { getJson } from "@/lib/client";
import { hindiDate } from "@/lib/dates";
import { readOutbox, type OutboxVisit } from "@/lib/outbox";
import { DANGER_LABEL, fieldValue } from "@/lib/speech-text";
import { DANGER_SIGNS, type VisitView } from "@/lib/types";

/** The village register: every confirmed visit, grouped by date, in the paper register's columns. */
export default function RegisterPage() {
  const [visits, setVisits] = useState<VisitView[] | null>(null);
  const [waiting, setWaiting] = useState<OutboxVisit[]>([]);

  useEffect(() => {
    getJson<{ visits: VisitView[] }>("/api/visits").then((d) => setVisits(d.visits)).catch(() => setVisits([]));
    setWaiting(readOutbox());
  }, []);

  const dates = [...new Set((visits ?? []).map((v) => v.visitDate))];

  return (
    <Shell wide>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">
          <T hi="विज़िट रजिस्टर" en="Visit register" />
        </h1>
        <div className="no-print flex gap-2">
          <a href="/api/visits/export" className="flex items-center gap-1.5 rounded-xl border border-line bg-card px-3 py-2 text-sm font-semibold">
            <DownloadIcon className="h-4 w-4" />
            CSV
          </a>
          <button type="button" onClick={() => window.print()} className="flex items-center gap-1.5 rounded-xl border border-line bg-card px-3 py-2 text-sm font-semibold">
            <PrintIcon className="h-4 w-4" />
            <T hi="छापिए" en="print" inline />
          </button>
        </div>
      </div>

      {waiting.length > 0 && (
        <p className="mb-3 rounded-xl border border-marigold bg-marigold-soft px-3 py-2 text-sm font-semibold">
          <T hi={`${waiting.length} विज़िट अभी भेजी नहीं गई (नेटवर्क का इंतज़ार)`} en={`${waiting.length} visit(s) not synced yet, waiting for the network`} />
        </p>
      )}

      {visits === null && <div className="h-40 animate-pulse rounded-2xl bg-line/60" />}
      {visits?.length === 0 && (
        <p className="rounded-2xl border border-line bg-card px-4 py-6 text-center text-muted">
          <T hi="अभी कोई विज़िट दर्ज नहीं है।" en="No visits recorded yet." />
        </p>
      )}

      {dates.map((date) => (
        <section key={date} className="mb-5">
          <h2 className="mb-1.5 text-sm font-bold text-muted">{hindiDate(date)}</h2>
          <div className="overflow-x-auto rounded-2xl border border-line bg-card">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-line text-xs text-muted">
                <tr>
                  {[
                    ["नाम", "Name"],
                    ["महीना", "Month"],
                    ["बीपी", "BP"],
                    ["वज़न", "Weight"],
                    ["Hb", "Hb"],
                    ["आयरन", "Iron"],
                    ["खतरे के लक्षण", "Danger signs"],
                    ["स्थिति", "Status"],
                  ].map(([hi, en]) => (
                    <th key={en} className="px-3 py-2 font-semibold">
                      <T hi={hi} en={en} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visits!
                  .filter((v) => v.visitDate === date)
                  .map((v) => {
                    const signs = DANGER_SIGNS.filter((s) => v.danger[s]);
                    return (
                      <tr key={v.id} className="border-b border-line last:border-b-0">
                        <td className="px-3 py-2.5 font-bold">
                          {v.nameHi}
                          <span className="block text-xs font-normal text-muted">{v.villageHi}</span>
                        </td>
                        <td className="px-3 py-2.5">{v.months}</td>
                        <td className={`px-3 py-2.5 font-semibold ${v.bpSys! >= 140 || v.bpDia! >= 90 ? "text-alert" : ""}`}>
                          {v.bpSys}/{v.bpDia}
                        </td>
                        <td className="px-3 py-2.5">{v.weightKg}</td>
                        <td className="px-3 py-2.5">{v.hb ?? "–"}</td>
                        <td className="px-3 py-2.5">{fieldValue("iron", v)?.hi === "ले रही हैं" ? "हाँ" : "नहीं"}</td>
                        <td className={`px-3 py-2.5 ${signs.length ? "font-semibold text-alert" : "text-muted"}`}>{signs.length ? signs.map((s) => DANGER_LABEL[s].hi).join(", ") : "–"}</td>
                        <td className="px-3 py-2.5">
                          <span className="mr-1 inline-block rounded-full bg-leaf-soft px-2 py-0.5 text-xs font-bold text-leaf-deep">
                            <T hi="दर्ज" en="confirmed" inline />
                          </span>
                          {v.risk.level !== "normal" && (
                            <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-bold ${v.risk.level === "refer_today" ? "bg-alert text-white" : "bg-marigold-soft"}`}>
                              {v.risk.level === "refer_today" ? <T hi="रेफर" en="refer" inline /> : <T hi="हाई रिस्क" en="high risk" inline />}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </Shell>
  );
}
