"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { T } from "@/components/gloss";
import { MicIcon } from "@/components/icons";
import { Shell } from "@/components/shell";
import { armVisit, chooseEngines, loadBeneficiaries, loadStatus, type AppStatus, type Engines } from "@/lib/client";
import { hindiDate } from "@/lib/dates";
import { englishOrdinal, hindiOrdinal } from "@/lib/numbers";
import { flushOutbox, readOutbox } from "@/lib/outbox";
import type { BeneficiaryView } from "@/lib/types";
import { unlockSpeech } from "@/lib/voice/tts";

export default function Home() {
  const router = useRouter();
  const [people, setPeople] = useState<BeneficiaryView[] | null>(null);
  const [status, setStatus] = useState<AppStatus | null>(null);
  const [engines, setEngines] = useState<Engines | null>(null);
  const [waiting, setWaiting] = useState(0);
  const [offline, setOffline] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [s, list] = await Promise.all([loadStatus(), loadBeneficiaries()]);
      setStatus(s);
      setEngines(chooseEngines(s));
      setPeople(list);
      setOffline(false);
    } catch {
      setOffline(true);
    }
    setWaiting(readOutbox().length);
  }, []);

  useEffect(() => {
    // send anything that was saved on the phone while offline, then show fresh data
    const sync = () => void flushOutbox().finally(refresh);
    sync();
    const onOutbox = () => setWaiting(readOutbox().length);
    window.addEventListener("online", sync);
    window.addEventListener("asha-vani-outbox", onOutbox);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("asha-vani-outbox", onOutbox);
    };
  }, [refresh]);

  const startVisit = (person?: BeneficiaryView) => {
    unlockSpeech(); // must happen inside the tap
    armVisit();
    router.push(person ? `/visit?b=${encodeURIComponent(person.id)}` : "/visit");
  };

  const due = people?.filter((p) => p.due !== "upcoming") ?? [];
  const upcoming = people?.filter((p) => p.due === "upcoming") ?? [];

  return (
    <Shell>
      <section className="mb-4">
        <h1 className="text-2xl font-bold leading-tight">
          {status ? (
            <T hi={`नमस्ते, ${status.asha.nameHi.split(" ")[0]} दीदी`} en={`Hello, ${status.asha.nameEn} (ASHA)`} />
          ) : (
            <T hi="नमस्ते" en="Hello" />
          )}
        </h1>
        {status && (
          <p className="mt-1 text-sm text-muted">
            {status.asha.villageHi}, {status.asha.blockHi} · {hindiDate(status.today)}
          </p>
        )}
      </section>

      {waiting > 0 && (
        <p className="mb-3 rounded-xl border border-marigold bg-marigold-soft px-3 py-2 text-sm font-semibold">
          <T hi={`${waiting} विज़िट फोन में रखी है। नेटवर्क आने पर अपने आप चली जाएगी।`} en={`${waiting} visit(s) kept on this phone. They will be sent when the network is back.`} />
        </p>
      )}
      {status?.temporaryStorage && (
        <p className="mb-3 rounded-xl border border-line bg-card px-3 py-2 text-sm text-muted">
          <T hi="यह डेमो है: यहाँ दर्ज विज़िट कुछ देर बाद अपने आप मिट जाती हैं।" en="Public demo: visits saved here reset from time to time. Run it with Docker to keep them." />
        </p>
      )}
      {offline && (
        <p className="mb-3 rounded-xl border border-line bg-card px-3 py-2 text-sm text-muted">
          <T hi="नेटवर्क नहीं मिल रहा।" en="Cannot reach the server right now." />
        </p>
      )}

      <h2 className="mb-2 flex items-baseline justify-between text-base font-bold">
        <T hi="आज की विज़िट" en="Visits due today" inline />
        <span className="rounded-full bg-leaf-soft px-2.5 py-0.5 text-sm text-leaf-deep">{due.length}</span>
      </h2>

      <ul className="flex flex-col gap-2.5">
        {people === null && !offline && [0, 1, 2].map((i) => <li key={i} className="h-[76px] animate-pulse rounded-2xl bg-line/60" />)}
        {due.map((p) => (
          <PersonCard key={p.id} person={p} onStart={() => startVisit(p)} />
        ))}
        {people !== null && due.length === 0 && (
          <li className="rounded-2xl border border-line bg-card px-4 py-5 text-center text-muted">
            <T hi="आज कोई विज़िट बाकी नहीं है।" en="No visits are due today." />
          </li>
        )}
      </ul>

      {upcoming.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-semibold text-muted">
            <T hi={`आने वाली विज़िट (${upcoming.length})`} en="Coming up" inline />
          </summary>
          <ul className="mt-2 flex flex-col gap-2.5">
            {upcoming.map((p) => (
              <PersonCard key={p.id} person={p} onStart={() => startVisit(p)} />
            ))}
          </ul>
        </details>
      )}

      <div className="sticky bottom-0 mt-auto pt-4">
        <div className="h-10 bg-gradient-to-t from-paper to-transparent" />
        <div className="bg-paper pb-3 pt-2 text-center">
          <button
            type="button"
            onClick={() => startVisit()}
            aria-label="बोलकर विज़िट दर्ज करें"
            className="relative mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-leaf text-white shadow-[0_10px_0_var(--color-leaf-deep)] transition active:translate-y-1.5 active:shadow-[0_4px_0_var(--color-leaf-deep)]"
          >
            <span className="mic-ring absolute inset-0 rounded-full border-4 border-marigold" />
            <MicIcon className="h-12 w-12" />
          </button>
          <p className="mt-5 text-lg font-bold">
            <T hi="बोलकर विज़िट दर्ज करें" en="Tap and speak the visit. No typing." />
          </p>
          {engines && (
            <p className="mx-auto mt-2 max-w-xs text-xs leading-snug text-muted">
              <T hi={engines.note.hi} en={engines.note.en} />
            </p>
          )}
        </div>
      </div>
    </Shell>
  );
}

function PersonCard({ person, onStart }: { person: BeneficiaryView; onStart: () => void }) {
  const risky = person.riskLevel !== "normal";
  return (
    <li>
      <button
        type="button"
        onClick={onStart}
        className="flex w-full items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 text-left shadow-[0_2px_0_var(--color-line)] active:translate-y-0.5 active:shadow-none"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-lg font-bold leading-snug">
            {risky && <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${person.riskLevel === "refer_today" ? "bg-alert" : "bg-marigold"}`} title="high risk" />}
            <span className="truncate">{person.nameHi}</span>
          </span>
          <span className="block truncate text-sm text-muted">
            <T hi={`पति: ${person.husbandHi} · ${hindiOrdinal(person.monthsNow)} महीना`} en={`${person.nameEn} · ${englishOrdinal(person.monthsNow)} month`} />
          </span>
        </span>
        {person.due === "overdue" ? (
          <span className="shrink-0 rounded-full bg-alert-soft px-2.5 py-1 text-xs font-bold text-alert">
            <T hi={`${person.daysOverdue} दिन बकाया`} en="overdue" />
          </span>
        ) : person.due === "today" ? (
          <span className="shrink-0 rounded-full bg-marigold-soft px-2.5 py-1 text-xs font-bold">
            <T hi="आज" en="today" />
          </span>
        ) : (
          <span className="shrink-0 text-xs text-muted">{hindiDate(person.nextVisitDate)}</span>
        )}
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-leaf-soft text-leaf-deep">
          <MicIcon className="h-5 w-5" />
        </span>
      </button>
    </li>
  );
}
