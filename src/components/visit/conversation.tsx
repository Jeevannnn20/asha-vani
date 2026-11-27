"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { T } from "@/components/gloss";
import { AlertIcon, CheckIcon, CloseIcon, MicIcon, SpeakerIcon, StopIcon } from "@/components/icons";
import type { Engines } from "@/lib/client";
import { riskMessage } from "@/lib/rules";
import type { ListenMode, SessionState, UiAction, VisitSession } from "@/lib/session";
import { fieldValue } from "@/lib/speech-text";
import type { BeneficiaryView, Say } from "@/lib/types";
import { Keypad } from "./keypad";
import { ReviewCard } from "./review-card";
import { Samples } from "./samples";

const LISTENING_FOR: Record<ListenMode, Say> = {
  visit: { hi: "सुन रही हूँ… पूरी विज़िट बोलिए", en: "Listening… say the whole visit" },
  name: { hi: "सुन रही हूँ… नाम बोलिए", en: "Listening… say her name" },
  which: { hi: "सुन रही हूँ… कौन सी?", en: "Listening… which one?" },
  months: { hi: "सुन रही हूँ… महीना बोलिए", en: "Listening… say the month" },
  bp: { hi: "सुन रही हूँ… बीपी बोलिए", en: "Listening… say the BP" },
  weight: { hi: "सुन रही हूँ… वज़न बोलिए", en: "Listening… say the weight" },
  hb: { hi: "सुन रही हूँ… हीमोग्लोबिन बोलिए", en: "Listening… say the haemoglobin" },
  iron: { hi: "सुन रही हूँ… हाँ या नहीं", en: "Listening… yes or no" },
  confirm: { hi: "सुन रही हूँ… “हाँ” बोलिए, या जो बदलना है", en: "Listening… say “yes”, or what to change" },
  change: { hi: "सुन रही हूँ… क्या बदलना है?", en: "Listening… what should change?" },
};

export function Conversation({ session, engines, onClose }: { session: VisitSession; engines: Engines; onClose: () => void }) {
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  const send = (action: UiAction) => session.dispatch(action);
  const { phase, beneficiary, risk, alert } = state;
  const finished = state.outcome !== null;
  const banner = !alert && state.reviewing && !finished ? riskMessage(risk) : null;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-4">
      <header className="flex items-center gap-3 py-3">
        <button type="button" onClick={onClose} aria-label="बंद करें" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-card">
          <CloseIcon className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          {beneficiary ? (
            <>
              <p className="truncate text-xl font-bold leading-tight">{beneficiary.nameHi}</p>
              <p className="truncate text-xs text-muted">
                <T hi={`${beneficiary.villageHi} · पति: ${beneficiary.husbandHi}`} en={beneficiary.nameEn} inline />
              </p>
            </>
          ) : (
            <p className="text-xl font-bold">
              <T hi="नई विज़िट" en="New visit" inline />
            </p>
          )}
        </div>
      </header>

      {finished ? (
        <Finished state={state} />
      ) : phase === "blocked" ? (
        <Blocked state={state} onClose={onClose} />
      ) : (
        <>
          {banner && (
            <p className={`rise mb-3 flex items-start gap-2 rounded-2xl px-3.5 py-3 font-bold text-white ${risk.level === "refer_today" ? "bg-alert" : "bg-marigold text-ink"}`}>
              <AlertIcon className="mt-0.5 h-6 w-6 shrink-0" />
              <T hi={banner.hi} en={banner.en} />
            </p>
          )}

          {state.micBlocked && (
            <p className="mb-3 rounded-2xl border border-marigold bg-marigold-soft px-3.5 py-2.5 text-sm font-semibold">
              <T hi="माइक की अनुमति नहीं मिली। ब्राउज़र में माइक चालू करके माइक बटन दबाइए, या नीचे नमूना वाक्य आज़माइए।" en="The browser blocked the microphone. Allow it and tap the mic button, or try a sample sentence below." />
            </p>
          )}

          <Prompt state={state} />

          {state.heard && (
            <p className="rise mb-3 ml-8 rounded-2xl rounded-tr-sm bg-leaf-soft px-3.5 py-2.5 text-[17px] leading-snug text-leaf-deep">
              <span className="mb-0.5 block text-xs font-semibold text-muted">
                <T hi="आपने कहा" en="You said" inline />
              </span>
              “{state.heard}”
            </p>
          )}

          {(phase === "picking" || state.candidates.length > 1) && !beneficiary && (
            <PersonPicker people={phase === "picking" ? session.people : state.candidates} onPick={(person) => send({ type: "choose", person })} />
          )}

          {state.keypad && phase === "keypad" ? (
            <Keypad key={state.keypad} field={state.keypad} onSubmit={(values) => send({ type: "keypad", field: state.keypad!, values })} onVoice={() => send({ type: "mic" })} />
          ) : (
            <ReviewCard state={state} onEdit={(field) => send({ type: "edit", field })} />
          )}

          <div className="mt-3">
            <Samples mode={phase === "listening" || phase === "waiting" ? state.mode : null} open={engines.stt === null || state.micBlocked} onPick={(text) => send({ type: "typed", text })} />
          </div>

          {/* the keypad has its own buttons, so the dock steps aside for it */}
          {phase !== "keypad" && (
            <div className="sticky bottom-0 mt-auto pt-3">
              <div className="h-6 bg-gradient-to-t from-paper to-transparent" />
              <div className="bg-paper pb-1">
                <Dock state={state} send={send} />
                <p className="mt-2 text-center text-[11px] leading-snug text-muted">{engines.note.en}</p>
              </div>
            </div>
          )}
        </>
      )}

      {alert && risk.level === "refer_today" && (
        <div role="alertdialog" aria-live="assertive" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-alert px-6 text-center text-white">
          <AlertIcon className="h-24 w-24" />
          <p className="text-3xl font-bold leading-snug">{alert.hi}</p>
          <p lang="en" className="text-base opacity-90">
            {alert.en}
          </p>
          <button type="button" onClick={() => send({ type: "mic" })} className="mt-4 rounded-full border-2 border-white px-8 py-3 text-xl font-bold">
            <T hi="समझ गई" en="understood" inline />
          </button>
        </div>
      )}
    </div>
  );
}

function Prompt({ state }: { state: SessionState }) {
  if (!state.prompt) return null;
  const speaking = state.phase === "speaking";
  return (
    <div className="mb-3 flex items-start gap-2">
      <span className={`mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${speaking ? "bg-marigold text-ink" : "bg-line text-muted"}`}>
        <SpeakerIcon className="h-4 w-4" />
      </span>
      <p className="rounded-2xl rounded-tl-sm border border-line bg-card px-3.5 py-2.5 text-xl font-semibold leading-snug">
        <T hi={state.prompt.hi} en={state.prompt.en} glossClassName="pt-1" />
      </p>
    </div>
  );
}

function PersonPicker({ people, onPick }: { people: BeneficiaryView[]; onPick: (person: BeneficiaryView) => void }) {
  return (
    <ul className="rise mb-3 flex flex-col gap-2">
      {people.map((person) => (
        <li key={person.id}>
          <button type="button" onClick={() => onPick(person)} className="w-full rounded-2xl border-2 border-leaf bg-card px-4 py-3 text-left">
            <span className="block text-lg font-bold leading-snug">{person.nameHi}</span>
            <span className="block text-sm text-muted">
              <T hi={`पति: ${person.husbandHi}`} en={person.nameEn} inline />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Dock({ state, send }: { state: SessionState; send: (action: UiAction) => void }) {
  const { phase, mode, level, reviewing } = state;
  const canConfirm = reviewing && (phase === "listening" || phase === "speaking" || phase === "waiting");
  const label: Say =
    phase === "listening" && mode ? LISTENING_FOR[mode]
    : phase === "speaking" ? { hi: "बोल रही हूँ…", en: "Speaking…" }
    : phase === "thinking" ? { hi: "समझ रही हूँ…", en: "Working it out…" }
    : phase === "saving" ? { hi: "दर्ज कर रही हूँ…", en: "Saving…" }
    : phase === "keypad" ? { hi: "नंबर दबाकर भरिए", en: "Key in the number" }
    : phase === "picking" ? { hi: "सूची से नाम चुनिए", en: "Pick her name from the list" }
    : { hi: "माइक दबाकर बोलिए", en: "Tap the microphone and speak" };

  return (
    <div className="rounded-3xl border border-line bg-card p-3 shadow-[0_-6px_24px_rgba(28,43,42,0.08)]">
      <div className="mb-3 flex items-center gap-3">
        <Bars level={phase === "listening" ? level : 0} talking={phase === "speaking"} />
        <p className="flex-1 text-sm font-semibold leading-snug">
          <T hi={label.hi} en={label.en} />
        </p>
      </div>
      <div className={`grid gap-2 ${canConfirm ? "grid-cols-[1fr_auto]" : "grid-cols-1"}`}>
        {canConfirm && (
          <button type="button" onClick={() => send({ type: "confirm" })} className="flex items-center justify-center gap-2 rounded-2xl bg-ok py-4 text-2xl font-bold text-white shadow-[0_5px_0_#1d5a2b] active:translate-y-1 active:shadow-none">
            <CheckIcon className="h-7 w-7" />
            <T hi="सही है" en="correct, save" />
          </button>
        )}
        {phase === "listening" ? (
          <button type="button" onClick={() => send({ type: "stop" })} className={`flex items-center justify-center gap-2 rounded-2xl bg-alert text-white ${canConfirm ? "px-5" : "py-4 text-xl font-bold"}`}>
            <StopIcon className="h-7 w-7" />
            {!canConfirm && <T hi="रुक जाइए" en="stop listening" />}
          </button>
        ) : phase === "speaking" || phase === "waiting" ? (
          <button type="button" onClick={() => send({ type: "mic" })} className={`flex items-center justify-center gap-2 rounded-2xl bg-leaf text-white ${canConfirm ? "px-5" : "py-4 text-xl font-bold"}`}>
            <MicIcon className="h-7 w-7" />
            {!canConfirm && (phase === "speaking" ? <T hi="अभी बोलूँगी" en="skip, let me speak" /> : <T hi="बोलिए" en="speak" />)}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function Bars({ level, talking }: { level: number; talking: boolean }) {
  const shape = [0.45, 0.8, 1, 0.7, 0.5];
  return (
    <span className="flex h-10 w-14 shrink-0 items-center justify-center gap-1" aria-hidden>
      {shape.map((s, i) => (
        <span
          key={i}
          className={`w-1.5 rounded-full ${talking ? "talk-bar bg-marigold" : "bg-leaf transition-[height] duration-100"}`}
          style={talking ? { height: `${s * 100}%`, animationDelay: `${i * 0.12}s` } : { height: `${Math.max(12, level * s * 100)}%` }}
        />
      ))}
    </span>
  );
}

function Finished({ state }: { state: SessionState }) {
  const queued = state.outcome === "queued";
  const { saved, beneficiary, fields, risk } = state;
  const message = riskMessage(saved?.risk ?? risk);
  const line = (["months", "bp", "weight"] as const).map((k) => fieldValue(k, saved ?? fields)?.hi).filter(Boolean).join(" · ");
  return (
    <div className="rise flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <span className={`flex h-24 w-24 items-center justify-center rounded-full text-white ${queued ? "bg-marigold" : "bg-ok"}`}>
        <CheckIcon className="h-14 w-14" />
      </span>
      <h1 className="text-2xl font-bold leading-snug">
        {queued ? <T hi="विज़िट फोन में रखी है" en="Kept on the phone. It will be sent when the network is back." /> : <T hi="विज़िट दर्ज हो गया" en="The visit is saved" />}
      </h1>
      <p className="text-lg font-semibold">
        {beneficiary?.nameHi}
        <span className="block text-base font-normal text-muted">{line}</span>
      </p>
      {message && (
        <p className={`flex items-start gap-2 rounded-2xl px-4 py-3 text-left font-bold ${(saved?.risk ?? risk).level === "refer_today" ? "bg-alert text-white" : "bg-marigold text-ink"}`}>
          <AlertIcon className="mt-0.5 h-6 w-6 shrink-0" />
          <T hi={message.hi} en={message.en} />
        </p>
      )}
      {!queued && saved && (
        <p className="text-sm text-muted">
          <T hi={`अगली विज़िट: ${saved.nextVisitDays} दिन बाद`} en={`Next visit in ${saved.nextVisitDays} days`} />
        </p>
      )}
      <div className="mt-4 grid w-full gap-2">
        <Link href="/" className="rounded-2xl bg-leaf py-4 text-xl font-bold text-white">
          <T hi="अगली विज़िट" en="next visit" />
        </Link>
        <Link href="/register" className="rounded-2xl border border-line bg-card py-3 font-semibold">
          <T hi="रजिस्टर देखिए" en="open the register" inline />
        </Link>
      </div>
    </div>
  );
}

function Blocked({ state, onClose }: { state: SessionState; onClose: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <AlertIcon className="h-16 w-16 text-marigold" />
      <p className="text-xl font-bold leading-snug">{state.prompt && <T hi={state.prompt.hi} en={state.prompt.en} />}</p>
      <button type="button" onClick={onClose} className="rounded-2xl bg-leaf px-8 py-3 text-lg font-bold text-white">
        <T hi="वापस जाइए" en="go back" inline />
      </button>
    </div>
  );
}
