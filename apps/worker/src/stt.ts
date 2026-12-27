import fs from "node:fs/promises";

export async function transcribeAudioFile(params: {
  filePath: string;
  language?: string | null;
  format: "txt" | "srt";
}): Promise<string> {
  const provider = process.env.STT_PROVIDER || "disabled";

  if (provider === "openai_whisper") {
    const key = process.env.OPENAI_API_KEY;
    if (!key) throw new Error("OPENAI_API_KEY is missing.");
    const bytes = await fs.readFile(params.filePath);
    const form = new FormData();
    form.append("file", new Blob([bytes]), "audio.mp3");
    form.append("model", "whisper-1");
    form.append("response_format", params.format === "srt" ? "srt" : "text");
    if (params.language && params.language !== "auto") {
      form.append("language", params.language);
    }
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form
    });
    if (!res.ok) {
      throw new Error(`OpenAI Whisper API error (${res.status}): ${await res.text()}`);
    }
    return await res.text();
  }

  if (provider === "deepgram") {
    const key = process.env.DEEPGRAM_API_KEY;
    if (!key) throw new Error("DEEPGRAM_API_KEY is missing.");
    const bytes = await fs.readFile(params.filePath);
    const url = new URL("https://api.deepgram.com/v1/listen");
    url.searchParams.set("model", "nova-2");
    url.searchParams.set("smart_format", "true");
    if (params.language && params.language !== "auto") {
      url.searchParams.set("language", params.language);
    }
    const res = await fetch(url.toString(), {
      method: "POST",
      headers: {
        Authorization: `Token ${key}`,
        "Content-Type": "application/octet-stream"
      },
      body: bytes
    });
    if (!res.ok) {
      throw new Error(`Deepgram API error (${res.status}): ${await res.text()}`);
    }
    const json = (await res.json()) as {
      results?: { channels?: Array<{ alternatives?: Array<{ transcript?: string }> }> };
    };
    return json.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "";
  }

  throw new Error(
    "Speech-to-Text provider is disabled. Configure STT_PROVIDER=openai_whisper or deepgram with a valid API key."
  );
}
