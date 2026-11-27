"use client";

import { useCallback, useEffect, useState } from "react";
import { T } from "@/components/gloss";
import { AlertIcon } from "@/components/icons";
import { Shell } from "@/components/shell";
import { getJson } from "@/lib/client";
import { hindiDate } from "@/lib/dates";
import type { AnmBoard } from "@/lib/db";
import { REASON_TEXT } from "@/lib/rules";
import type { VisitView } from "@/lib/types";

/** What the ANM supervisor sees: women to refer today first, then high risk, then overdue visits. */
export default function AnmPage() {
  const [board, setBoard] = useState<AnmBoard | null>(null);
  const load = useCallback(() => void getJson<AnmBoard>("/api/anm").then(setBoard).catch(() => {}), []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 10_000); // a flagged visit shows up here within seconds
    return () => clearInterval(timer);
  }, [load]);

  return (
    <Shell wide>
      <h1 className="mb-1 text-2xl font-bold">
        <T hi="एएनएम दीदी का पेज" en="ANM supervisor page" />
      </h1>
      <p className="mb-4 text-sm text-muted">
        <T hi="जिन महिलाओं को आज देखना ज़रूरी है, वे सबसे ऊपर हैं।" en="Women who need attention today are at the top. Updates every 10 seconds." />
      </p>

      {board === null && <div className="h-40 animate-pulse rounded-2xl bg-line/60" />}

      {board && (
        <>
          <Section tone="alert" hi="आज ही रेफर करें" en="Refer today" count={board.referToday.length}>
            {board.referToday.map((v) => (
              <VisitCard key={v.id} visit={v} tone="alert" />
            ))}
          </Section>
          <Section tone="amber" hi="हाई रिस्क" en="High risk" count={board.highRisk.length}>
            {board.highRisk.map((v) => (
              <VisitCard key={v.id} visit={v} tone="amber" />
            ))}
          </Section>
          <Section tone="plain" hi="बकाया विज़िट" en="Overdue visits" count={board.overdue.length}>
            {board.overdue.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3">
                <span>
                  <span className="block text-lg font-bold leading-snug">{p.nameHi}</span>
                  <span className="block text-sm text-muted">
                    <T hi={`${p.villageHi} · पति: ${p.husbandHi}`} en={p.nameEn} inline />
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-alert-soft px-2.5 py-1 text-xs font-bold text-alert">
                  <T hi={`${p.daysOverdue} दिन बकाया`} en="overdue" />
                </span>
              </li>
            ))}
          </Section>
        </>
      )}
    </Shell>
  );
}

function Section({ tone, hi, en, count, children }: { tone: "alert" | "amber" | "plain"; hi: string; en: string; count: number; children: React.ReactNode }) {
  const chip = tone === "alert" ? "bg-alert text-white" : tone === "amber" ? "bg-marigold text-ink" : "bg-line text-ink";
  return (
    <section className="mb-5">
      <h2 className="mb-2 flex items-center gap-2 text-base font-bold">
        <T hi={hi} en={en} inline />
        <span className={`rounded-full px-2.5 py-0.5 text-sm ${chip}`}>{count}</span>
      </h2>
      {count === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-muted">
          <T hi="कोई नहीं" en="none" inline />
        </p>
      ) : (
        <ul className="flex flex-col gap-2.5">{children}</ul>
      )}
    </section>
  );
}

function VisitCard({ visit, tone }: { visit: VisitView; tone: "alert" | "amber" }) {
  return (
    <li className={`rounded-2xl border-2 bg-card px-4 py-3 ${tone === "alert" ? "border-alert" : "border-marigold"}`}>
      <div className="flex items-start justify-between gap-3">
        <span>
          <span className="block text-xl font-bold leading-snug">{visit.nameHi}</span>
          <span className="block text-sm text-muted">
            <T hi={`${visit.villageHi} · पति: ${visit.husbandHi} · ${visit.months} महीना`} en={`${visit.nameEn} · month ${visit.months}`} />
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-2xl font-bold leading-none">
            {visit.bpSys}/{visit.bpDia}
          </span>
          <span className="text-xs text-muted">
            <T hi={`बीपी · ${hindiDate(visit.visitDate)}`} en="BP at last visit" />
          </span>
        </span>
      </div>
      <p className={`mt-2 flex items-start gap-2 rounded-xl px-3 py-2 text-sm font-bold ${tone === "alert" ? "bg-alert text-white" : "bg-marigold-soft"}`}>
        <AlertIcon className="mt-0.5 h-5 w-5 shrink-0" />
        <T hi={visit.risk.reasons.map((r) => REASON_TEXT[r].hi).join(", ")} en={visit.risk.reasons.map((r) => REASON_TEXT[r].en).join(", ")} />
      </p>
      {visit.transcript && <p className="mt-2 text-xs leading-snug text-muted">“{visit.transcript}”</p>}
    </li>
  );
}
