import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export const dynamic = "force-dynamic";

type GenerateTemplateMode = "example" | "description" | "preview";

async function callLlmText(
  provider: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  if (provider === "anthropic" || model.startsWith("claude-")) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: 1500,
        temperature: 0.2,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
      }),
    });

    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Error Anthropic (${res.status}): ${detail}`);
    }

    const data = (await res.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    return data.content?.map((c) => c.text || "").join("") ?? "";
  }

  const ai = new GoogleGenAI({ apiKey });
  const result = await ai.models.generateContent({
    model,
    contents: userPrompt,
    config: {
      systemInstruction: systemPrompt,
      temperature: 0.2,
    },
  });

  return result.text ?? "";
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      mode?: GenerateTemplateMode;
      input?: string;
    };

    const mode: GenerateTemplateMode = body.mode || "description";
    const input = body.input?.trim() ?? "";

    if (!input) {
      return NextResponse.json(
        { error: "El texto de entrada está vacío." },
        { status: 400 }
      );
    }

    const provider = (
      req.headers.get("x-llm-provider") ||
      process.env.LLM_PROVIDER ||
      "gemini"
    )
      .trim()
      .toLowerCase();

    const apiKey =
      req.headers.get("x-llm-key")?.trim() || process.env.LLM_API_KEY;

    const model =
      req.headers.get("x-llm-model")?.trim() ||
      process.env.LLM_MODEL ||
      (provider === "anthropic" ? "claude-sonnet-5-5" : "gemini-4-neon");

    if (!apiKey) {
      return NextResponse.json(
        { error: "Falta LLM_API_KEY para usar el creador inteligente." },
        { status: 400 }
      );
    }

    let systemPrompt = "";
    let userPrompt = "";

    if (mode === "example") {
      systemPrompt = `Eres un experto en informática médica para APS en Chile (AVIS / Rayen).
Analiza la ficha clínica de ejemplo entregada y extrae su plantilla reutilizable:
1. Conserva la estructura exacta, el orden de secciones y el estilo de redacción del médico.
2. Reemplaza todos los datos particulares del paciente por marcadores genéricos entre corchetes (ej. [Motivo de consulta], [Hallazgo examen físico]) e incluye instrucciones condicionales breves (ej. "si no se menciona, omitir").
3. FORMATO ESTRICTO: Texto plano limpio con títulos en MAYÚSCULAS y guiones (-). Prohibido usar Markdown (**, *, ###) o LaTeX.
4. Devuelve únicamente la plantilla lista para usar, sin saludos ni explicaciones.`;
      userPrompt = `Ficha clínica de ejemplo:\n\n${input}`;
    } else if (mode === "description") {
      systemPrompt = `Eres un experto en informática médica para APS en Chile (AVIS / Rayen).
Crea una plantilla clínica reutilizable a partir de la descripción del médico.
1. Usa texto plano limpio con títulos en MAYÚSCULAS y guiones (-). Prohibido usar Markdown (**, *, ###) o LaTeX.
2. Incluye marcadores claros e instrucciones condicionales (ej. omitir lo no mencionado).
3. Devuelve únicamente la plantilla lista para usar, sin saludos.`;
      userPrompt = `Descripción de la plantilla solicitada:\n${input}`;
    } else {
      systemPrompt = `Eres un escribano médico chileno (APS). Genera una nota clínica de prueba usando exactamente la plantilla entregada y una consulta ficticia breve de morbilidad o control crónico.
Usa texto plano limpio (sin ** ni ###).`;
      userPrompt = `Plantilla a probar:\n${input}\n\nConsulta ficticia: Paciente adulto consulta por tos seca de 4 días y odinofagia leve, sin fiebre ni disnea. Antecedente de HTA en tratamiento con losartán 50 mg/día. Al examen: faringe levemente congestiva, murmullo vesicular presente sin ruidos agregados. Se indica paracetamol 500 mg cada 8h SOS y signos de alarma.`;
    }

    const resultText = await callLlmText(
      provider,
      apiKey,
      model,
      systemPrompt,
      userPrompt
    );

    return NextResponse.json({ text: resultText.trim() });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Error al generar plantilla con IA.",
        detail: err instanceof Error ? err.message : "Error desconocido",
      },
      { status: 500 }
    );
  }
}
