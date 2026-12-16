import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Emite un token efímero de Deepgram (TTL 30s) usando la llave BYOK del header
 * x-deepgram-key o DEEPGRAM_API_KEY del servidor como fallback.
 */
export async function POST(req: NextRequest) {
  const headerKey = req.headers.get("x-deepgram-key")?.trim();
  const apiKey = headerKey || process.env.DEEPGRAM_API_KEY;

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
    const response = await fetch("https://api.deepgram.com/v1/auth/grant", {
      method: "POST",
      headers: {
        Authorization: `Token ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ttl_seconds: 30 }),
      cache: "no-store",
    });

    if (!response.ok) {
      const detail = await response.text();
      return NextResponse.json(
        { error: "No se pudo emitir el token efímero de Deepgram.", detail },
        { status: response.status }
      );
    }

    const data = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
    };

    if (!data.access_token) {
      return NextResponse.json(
        { error: "Respuesta inválida de Deepgram al generar token." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      token: data.access_token,
      expiresIn: data.expires_in ?? 30,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Error de red al solicitar token efímero de Deepgram.",
        detail: err instanceof Error ? err.message : "Error desconocido",
      },
      { status: 500 }
    );
  }
}
