"use client";

import { T } from "@/components/gloss";
import type { ListenMode } from "@/lib/session";

interface Sample {
  hi: string;
  /** What this sample shows. */
  en: string;
}

/**
 * Ready-made sentences that stand in for the microphone. They exist so the
 * flow can be tried in a browser that cannot listen, or in a silent room;
 * each one goes through exactly the same path as a spoken sentence.
 */
const SAMPLES: Record<ListenMode, Sample[]> = {
  visit: [
    { hi: "गीता देवी छठा महीना बीपी 118 बाय 76 वजन 55 किलो आयरन की गोली रोज ले रही है कोई तकलीफ नहीं", en: "A complete, normal visit" },
    { hi: "रेखा कुमारी आठवां महीना बीपी 150 बाय 100 वजन 60 किलो पैर में सूजन है आयरन की गोली ले रही है", en: "High BP with swelling: the danger alert" },
    { hi: "सुनीता सातवां महीना बीपी 120 बाय 80", en: "Two women called Sunita; weight and iron not said" },
    { hi: "अनीता यादव चौथा महीना बीपी 300 बाय 95 वजन 48 किलो आयरन ले रही है", en: "An impossible BP: asked again, never saved" },
  ],
  name: [
    { hi: "पूनम देवी", en: "Poonam Devi" },
    { hi: "सुनीता", en: "Sunita (two women share the name)" },
  ],
  which: [
    { hi: "सुनीता देवी", en: "Sunita Devi" },
    { hi: "कुमारी", en: "the surname is enough" },
  ],
  months: [
    { hi: "सातवां महीना", en: "seventh month" },
    { hi: "सात", en: "just the number" },
  ],
  bp: [
    { hi: "120 बाय 80", en: "120 by 80" },
    { hi: "एक सौ चालीस बाय नब्बे", en: "140 by 90, in words" },
    { hi: "300 बाय 95", en: "impossible: asked again" },
  ],
  weight: [
    { hi: "52 किलो", en: "52 kg" },
    { hi: "बावन", en: "fifty-two, in words" },
    { hi: "पांच सौ", en: "impossible: asked again" },
  ],
  hb: [
    { hi: "साढ़े नौ", en: "9.5" },
    { hi: "11", en: "11" },
  ],
  iron: [
    { hi: "हाँ, रोज ले रही है", en: "yes, every day" },
    { hi: "नहीं ले रही", en: "not taking them" },
  ],
  confirm: [
    { hi: "हाँ, सही है", en: "yes, correct: saves the visit" },
    { hi: "वजन 52 नहीं, 54", en: "a spoken correction" },
    { hi: "सूजन नहीं है", en: "takes back a danger sign" },
    { hi: "बीपी 130 बाय 85", en: "changes only the BP" },
  ],
  change: [
    { hi: "वजन 54 किलो", en: "weight 54 kg" },
    { hi: "बीपी 130 बाय 85", en: "BP 130 by 85" },
    { hi: "आयरन नहीं ले रही", en: "not taking iron" },
  ],
};

export function Samples({ mode, open, onPick }: { mode: ListenMode | null; open: boolean; onPick: (text: string) => void }) {
  if (!mode) return null;
  return (
    <details open={open} className="rounded-2xl border border-dashed border-line px-3 py-2 text-sm">
      <summary className="cursor-pointer font-semibold text-muted">
        <T hi="बिना माइक के आज़माएँ" en="Try without a microphone: tap a sample sentence" inline />
      </summary>
      <ul className="mt-2 flex flex-col gap-1.5 pb-1">
        {SAMPLES[mode].map((sample) => (
          <li key={sample.hi}>
            <button type="button" onClick={() => onPick(sample.hi)} className="w-full rounded-xl border border-line bg-card px-3 py-2 text-left active:bg-leaf-soft">
              <span className="block font-semibold leading-snug">“{sample.hi}”</span>
              <span lang="en" className="block text-xs text-muted">
                {sample.en}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
