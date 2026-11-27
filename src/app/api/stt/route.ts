import { listBeneficiaries } from "@/lib/db";

export const dynamic = "force-dynamic";

const MAX_BYTES = 6 * 1024 * 1024;
const MEDICAL_TERMS = ["बीपी", "वज़न", "हीमोग्लोबिन", "आयरन की गोली", "सूजन", "सिर दर्द", "टीटी", "महीना", "किलो"];

/**
 * Speech to text through Sarvam (Saaras). The audio is passed straight on and
 * is never written to disk. Without a key this route says so, and the app
 * uses the browser's own speech recognition instead.
 */
export async function POST(request: Request) {
  const key = process.env.SARVAM_API_KEY;
  if (!key) return Response.json({ error: "key_not_set", message: "SARVAM_API_KEY is not set." }, { status: 503 });

  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) return Response.json({ error: "no_audio" }, { status: 400 });
  if (audio.size > MAX_BYTES) return Response.json({ error: "audio_too_large" }, { status: 413 });

  const type = audio.type || "audio/webm";
  const extension = type.includes("mp4") ? "mp4" : type.includes("ogg") ? "ogg" : type.includes("wav") ? "wav" : "webm";
  // bias recognition towards the names on this ASHA's own list
  const names = listBeneficiaries().flatMap((b) => [b.nameHi, b.villageHi]);
  const keyterms = [...new Set([...names, ...MEDICAL_TERMS])].slice(0, 50);

  const upstream = new FormData();
  upstream.append("file", audio, `visit.${extension}`);
  upstream.append("model", process.env.SARVAM_STT_MODEL || "saaras:v4");
  // "verbatim" returns the words as spoken, with no rewriting of numbers
  upstream.append("mode", process.env.SARVAM_STT_MODE || "verbatim");
  upstream.append("language_code", "hi-IN");
  upstream.append("keyterms", JSON.stringify(keyterms));

  try {
    const response = await fetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: { "api-subscription-key": key },
      body: upstream,
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      return Response.json({ error: "stt_failed", status: response.status, detail }, { status: 502 });
    }
    const data = (await response.json()) as { transcript?: string; language_code?: string | null };
    return Response.json({ transcript: data.transcript ?? "", language: data.language_code ?? null, provider: "sarvam" });
  } catch {
    return Response.json({ error: "stt_unreachable" }, { status: 502 });
  }
}
