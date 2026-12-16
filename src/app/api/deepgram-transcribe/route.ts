import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

async function callDeepgramListen(
  apiKey: string,
  audioBuffer: ArrayBuffer,
  contentType: string,
  diarize: boolean,
  withRedact: boolean
) {
  const params = new URLSearchParams({
    model: "nova-3-medical",
    language: "multi",
    smart_format: "true",
    punctuate: "true",
    diarize: diarize ? "true" : "false",
    mip_opt_out: "true",
  });

  if (withRedact) {
    params.append("redact", "pci");
    params.append("redact", "pii");
  }

  return fetch(`https://api.deepgram.com/v1/listen?${params.toString()}`, {
    method: "POST",
    headers: {
      Authorization: `Token ${apiKey}`,
      "Content-Type": contentType || "audio/webm",
    },
    body: audioBuffer,
    cache: "no-store",
  });
}

/**
 * Transcribe audio pregrabado usando Deepgram REST API (nova-3-medical)
 * con redacción nativa PII/PCI y fallback automático si la API devuelve 400.
 */
export async function POST(req: NextRequest) {
  const apiKey =
    req.headers.get("x-deepgram-key")?.trim() || process.env.DEEPGRAM_API_KEY;
  const diarize = req.headers.get("x-diarize") === "true";

  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Falta DEEPGRAM_API_KEY. Configura tu llave en ⚙️ Configuración.",
      },
      { status: 400 }
    );
  }

  try {
    const formData = await req.formData();
    const audioFile = formData.get("audio");

    if (!audioFile || !(audioFile instanceof Blob)) {
      return NextResponse.json(
        { error: "No se recibió archivo de audio." },
        { status: 400 }
      );
    }

    const arrayBuffer = await audioFile.arrayBuffer();
    const contentType = audioFile.type || "audio/webm";

    let dgRes = await callDeepgramListen(
      apiKey,
      arrayBuffer,
      contentType,
      diarize,
      true
    );

    if (dgRes.status === 400) {
      dgRes = await callDeepgramListen(
        apiKey,
        arrayBuffer,
        contentType,
        diarize,
        false
      );
    }

    if (!dgRes.ok) {
      const detail = await dgRes.text();
      return NextResponse.json(
        { error: "Error de Deepgram al transcribir.", detail },
        { status: dgRes.status }
      );
    }

    const data = (await dgRes.json()) as {
      results?: {
        channels?: Array<{
          alternatives?: Array<{
            transcript?: string;
          }>;
        }>;
      };
    };

    const transcript =
      data.results?.channels?.[0]?.alternatives?.[0]?.transcript?.trim() ?? "";

    return NextResponse.json({ transcript });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Error al procesar el audio en Deepgram.",
        detail: err instanceof Error ? err.message : "Error desconocido",
      },
      { status: 500 }
    );
  }
}
