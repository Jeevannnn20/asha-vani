export const dynamic = "force-dynamic";

/**
 * Text to speech through Sarvam (Bulbul). Without a key this route says so,
 * and the app speaks with the browser's own Hindi voice instead.
 */
export async function POST(request: Request) {
  const key = process.env.SARVAM_API_KEY;
  if (!key) return Response.json({ error: "key_not_set", message: "SARVAM_API_KEY is not set." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim().slice(0, 1200) : "";
  if (!text) return Response.json({ error: "no_text" }, { status: 400 });

  try {
    const response = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: { "api-subscription-key": key, "content-type": "application/json" },
      body: JSON.stringify({
        text,
        language_code: "hi-IN",
        model: process.env.SARVAM_TTS_MODEL || "bulbul:v3",
        speaker: process.env.SARVAM_TTS_SPEAKER || "priya",
        pace: 0.9, // a little slow, so numbers are easy to check by ear
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      return Response.json({ error: "tts_failed", status: response.status, detail }, { status: 502 });
    }
    const data = (await response.json()) as { audios?: string[] };
    const audio = data.audios?.[0];
    if (!audio) return Response.json({ error: "tts_empty" }, { status: 502 });
    return new Response(Buffer.from(audio, "base64"), { headers: { "content-type": "audio/wav", "cache-control": "no-store" } });
  } catch {
    return Response.json({ error: "tts_unreachable" }, { status: 502 });
  }
}
