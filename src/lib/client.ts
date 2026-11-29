/** Browser-side helpers shared by the pages. */
import type { BeneficiaryView, Say } from "./types";
import { browserSttSupported, recordingSupported, type SttProvider } from "./voice/stt";
import type { TtsProvider } from "./voice/tts";

export interface AppStatus {
  sarvam: boolean;
  /** The server has no permanent disk, so saved visits reset from time to time. */
  temporaryStorage: boolean;
  asha: { nameHi: string; nameEn: string; villageHi: string; villageEn: string; blockHi: string; blockEn: string };
  today: string;
}

export async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`${url} → ${response.status}`);
  return (await response.json()) as T;
}

export const loadStatus = () => getJson<AppStatus>("/api/status");
export const loadBeneficiaries = async () => (await getJson<{ beneficiaries: BeneficiaryView[] }>("/api/beneficiaries")).beneficiaries;

export interface Engines {
  /** `null` when this browser cannot listen at all. */
  stt: SttProvider | null;
  tts: TtsProvider;
  /** One line telling the user which engines are in use and what is not set. */
  note: Say;
}

/** Picks the speech engines: Sarvam when its key is set, otherwise the browser's own. */
export function chooseEngines(status: AppStatus): Engines {
  if (status.sarvam && recordingSupported()) {
    return { stt: "sarvam", tts: "sarvam", note: { hi: "Sarvam की आवाज़ पहचान चालू है", en: "Using Sarvam speech recognition and voice" } };
  }
  const keyNote = status.sarvam ? "" : " · SARVAM_API_KEY not set";
  if (browserSttSupported()) {
    return { stt: "browser", tts: status.sarvam ? "sarvam" : "browser", note: { hi: "ब्राउज़र की आवाज़ पहचान चालू है", en: `Using the browser's own Hindi speech recognition${keyNote}` } };
  }
  return {
    stt: null,
    tts: status.sarvam ? "sarvam" : "browser",
    note: { hi: "इस ब्राउज़र में आवाज़ पहचान नहीं है। Chrome में खोलिए, या नीचे नमूना वाक्य आज़माइए।", en: `This browser has no speech recognition. Open in Chrome, or try the sample sentences below${keyNote}` },
  };
}

// The home screen's microphone tap carries over to the visit screen, so the
// visit starts listening at once instead of asking for a second tap.
let armed = false;
export const armVisit = () => void (armed = true);
export const takeArmed = () => {
  const was = armed;
  armed = false;
  return was;
};
