"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { T } from "@/components/gloss";
import { BackIcon, MicIcon } from "@/components/icons";
import { Conversation } from "@/components/visit/conversation";
import { chooseEngines, loadBeneficiaries, loadStatus, takeArmed, type AppStatus, type Engines } from "@/lib/client";
import { VisitSession } from "@/lib/session";
import type { BeneficiaryView } from "@/lib/types";
import { unlockSpeech } from "@/lib/voice/tts";

export default function VisitPage() {
  return (
    <Suspense>
      <VisitScreen />
    </Suspense>
  );
}

interface Setup {
  status: AppStatus;
  people: BeneficiaryView[];
  engines: Engines;
}

function VisitScreen() {
  const router = useRouter();
  const personId = useSearchParams().get("b");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [failed, setFailed] = useState(false);
  const [session, setSession] = useState<VisitSession | null>(null);
  const live = useRef<VisitSession | null>(null);

  useEffect(() => {
    Promise.all([loadStatus(), loadBeneficiaries()])
      .then(([status, people]) => setSetup({ status, people, engines: chooseEngines(status) }))
      .catch(() => setFailed(true));
  }, []);

  const begin = useCallback(() => {
    if (!setup || live.current) return;
    unlockSpeech();
    const next = new VisitSession({
      people: setup.people,
      preselected: setup.people.find((p) => p.id === personId) ?? null,
      stt: setup.engines.stt,
      tts: setup.engines.tts,
      today: setup.status.today,
    });
    live.current = next;
    setSession(next);
    void next.run();
  }, [setup, personId]);

  // arriving from the home screen's microphone: start listening straight away
  useEffect(() => {
    if (setup && takeArmed()) begin();
  }, [setup, begin]);

  // leaving the screen stops the microphone and the voice
  useEffect(() => () => live.current?.dispatch({ type: "abort" }), []);

  const close = () => {
    live.current?.dispatch({ type: "abort" });
    router.push("/");
  };

  if (session && setup) return <Conversation session={session} engines={setup.engines} onClose={close} />;

  const person = setup?.people.find((p) => p.id === personId);
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-6 px-6 text-center">
      <button type="button" onClick={close} className="absolute left-4 top-4 flex h-11 w-11 items-center justify-center rounded-full border border-line bg-card" aria-label="वापस">
        <BackIcon className="h-5 w-5" />
      </button>
      {failed ? (
        <p className="text-lg font-semibold">
          <T hi="नेटवर्क नहीं मिल रहा। दोबारा कोशिश कीजिए।" en="Cannot reach the server. Please try again." />
        </p>
      ) : (
        <>
          <h1 className="text-2xl font-bold leading-snug">
            {person ? <T hi={`${person.nameHi} की विज़िट`} en={`Visit for ${person.nameEn}`} /> : <T hi="नई विज़िट" en="New visit" />}
          </h1>
          <button
            type="button"
            onClick={begin}
            disabled={!setup}
            aria-label="शुरू करें"
            className="relative flex h-32 w-32 items-center justify-center rounded-full bg-leaf text-white shadow-[0_10px_0_var(--color-leaf-deep)] active:translate-y-1.5 active:shadow-[0_4px_0_var(--color-leaf-deep)] disabled:opacity-50"
          >
            <span className="mic-ring absolute inset-0 rounded-full border-4 border-marigold" />
            <MicIcon className="h-14 w-14" />
          </button>
          <p className="text-lg font-bold">
            <T hi="माइक दबाइए और बोलिए" en="Tap the microphone and speak" />
          </p>
          {setup && <p className="max-w-xs text-xs leading-snug text-muted">{setup.engines.note.en}</p>}
        </>
      )}
    </div>
  );
}
