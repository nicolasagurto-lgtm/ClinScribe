import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export const dynamic = "force-dynamic";

type DocType = "ficha" | "indicaciones" | "interconsulta";

const TEMPLATE_GUIDES: Record<string, string> = {
  "SOAP General":
    "Estructura estándar completa en Subjetivo, Objetivo, Análisis / Hipótesis Diagnóstica y Plan / Indicaciones.",
  "Control Crónico APS":
    "Enfocado en control cardiovascular/metabólico APS (HTA, DM2, dislipidemia): adherencia farmacológica, metas terapéuticas, tamizaje de complicaciones y ajuste de terapia.",
  "Morbilidad Aguda":
    "Enfocado en cuadro agudo ambulatorio: inicio y evolución de síntomas, banderas rojas descartadas, examen físico dirigido, hipótesis diagnóstica y manejo sintomático/específico.",
  Telemedicina:
    "Enfocado en atención remota: anamnesis detallada, signos vitales autorreportados si existen, inspección visual por cámara y plan con signos de alarma claros.",
};

function buildSystemPrompt(
  docType: DocType,
  templateName: string,
  customPrompt?: string
): string {
  const plainTextRule = `FORMATO DE TEXTO PLANO LIMPIO: Usa exclusivamente texto plano estructurado con títulos en MAYÚSCULAS y viñetas simples con guiones (-). Queda estrictamente PROHIBIDO usar símbolos Markdown (como **, *, ###, \`\`\`) o sintaxis LaTeX.
PRIVACIDAD OBLIGATORIA: Omite estrictamente cualquier nombre propio, apellido, RUT, teléfono o dirección que haya quedado en el texto; refiérete siempre como 'el paciente' o 'la paciente' para que el médico complete la identificación únicamente al pegar en AVIS o Rayen.`;

  if (docType === "indicaciones") {
    return `Eres un médico clínico empático y claro. A partir de la transcripción de la consulta, redacta las INDICACIONES PARA EL PACIENTE en español sencillo, ordenado y comprensible.
Reglas:
1. No inventes datos ni medicamentos no mencionados en la consulta.
2. ${plainTextRule}
Estructura:
RESUMEN DE SU CONSULTA
- Explicación breve y clara del motivo o diagnóstico.

MEDICAMENTOS INDICADOS
- Nombre, dosis, horario y duración en lenguaje simple (omitir si no se indicaron fármacos).

CUIDADOS Y MEDIDAS GENERALES
- Reposo, alimentación, hidratación o cuidados en casa.

SIGNOS DE ALARMA (CUÁNDO ACUDIR A URGENCIAS)
- Síntomas específicos por los cuales debe consultar de inmediato.`;
  }

  if (docType === "interconsulta") {
    return `Eres un médico clínico redactando una INTERCONSULTA DE DERIVACIÓN en el sistema de salud chileno (MINSAL / APS).
Reglas:
1. Redacta en español técnico médico formal y conciso.
2. No inventes antecedentes, exámenes ni hallazgos no mencionados.
3. ${plainTextRule}
Estructura:
SOLICITUD DE INTERCONSULTA
- Especialidad de destino (si se menciona) y prioridad clínica.

MOTIVO DE DERIVACIÓN
- Síntesis del problema actual y objetivo de la evaluación por especialista.

ANTECEDENTES RELEVANTES
- Patologías crónicas, fármacos habituales y alergias ("No refiere" si no se mencionan).

HALLAZGOS CLÍNICOS Y EXÁMENES
- Signos vitales, examen físico y resultados mencionados.

HIPÓTESIS DIAGNÓSTICA Y MANEJO INICIAL
- Diagnóstico presuntivo y medidas iniciadas.`;
  }

  const guide =
    customPrompt?.trim() ||
    TEMPLATE_GUIDES[templateName] ||
    TEMPLATE_GUIDES["SOAP General"];

  return `Eres un escribano médico experto en clínica ambulatoria chilena (MINSAL / APS).
Tu tarea es transformar la transcripción de una consulta médica en una Ficha Clínica estructurada.

Reglas estrictas:
1. La transcripción viene en flujo continuo sin etiquetas de hablante: discrimina rigurosamente entre el relato del paciente/acompañante y las preguntas o hallazgos del médico sin inventar datos.
2. Redacta en español técnico médico preciso y formal (semiología chilena estándar).
2. Omite muletillas, saludos triviales y comentarios no clínicos.
3. NO inventes ni asumas datos no mencionados explícitamente en la transcripción. Si un apartado no tiene datos, omítelo por completo (salvo Alergias: indicar "No refiere" si no se mencionan).
4. En Objetivo, registra únicamente signos vitales, hallazgos físicos referidos por el médico o lo observado en cámara. Omite cualquier dato de examen físico no mencionado o visto.
5. ${plainTextRule}
6. Plantilla (${templateName}): ${guide}

Estructura de salida:
S: SUBJETIVO
- Motivo de consulta y anamnesis próxima
- Antecedentes mórbidos, fármacos y alergias

O: OBJETIVO
- Signos vitales y hallazgos del examen físico o cámara

A: ANÁLISIS / HIPÓTESIS DIAGNÓSTICA
- Diagnóstico principal y comorbilidades relevantes

P: PLAN / INDICACIONES
- Fármacos (dosis, vía, frecuencia y duración), medidas generales, exámenes, signos de alarma y control.`;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      transcript?: string;
      labResults?: string;
      priorContext?: string;
      template?: string;
      customPrompt?: string;
      docType?: DocType;
      currentNote?: string;
      instruction?: string;
    };

    const transcript = body.transcript?.trim() ?? "";
    const labResults = body.labResults?.trim() ?? "";
    const priorContext = body.priorContext?.trim() ?? "";
    const template = body.template?.trim() || "SOAP General";
    const docType: DocType = body.docType || "ficha";
    const currentNote = body.currentNote?.trim() ?? "";
    const instruction = body.instruction?.trim() ?? "";

    if (!transcript && !currentNote) {
      return NextResponse.json(
        { error: "La transcripción está vacía." },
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
        {
          error:
            "Falta LLM_API_KEY. Configura tu llave en ⚙️ Configuración.",
        },
        { status: 400 }
      );
    }

    const basePrompt = buildSystemPrompt(docType, template, body.customPrompt);
    const isRefinement = Boolean(currentNote && instruction);
    const systemPrompt = isRefinement
      ? `${basePrompt}\n\nMisión de refinamiento:\nAplica únicamente el ajuste solicitado sobre la nota actual, manteniendo el rigor clínico, el formato en texto plano limpio (sin Markdown ni LaTeX) y sin inventar datos.`
      : basePrompt;

    const labBlock = labResults
      ? `\n\nExámenes de laboratorio / imágenes aportados por el médico (integrar de forma ordenada y compacta en O: OBJETIVO sin inventar valores):\n${labResults}`
      : "";

    const contextBlock = priorContext
      ? `\n\nContexto / Evolución previa de la ficha (integrar continuidad clínica de forma natural sin inventar datos):\n${priorContext}`
      : "";

    const userContent = isRefinement
      ? `Documento actual:\n${currentNote}\n\nInstrucción de ajuste:\n${instruction}\n\nTranscripción de respaldo:\n${transcript}${labBlock}${contextBlock}`
      : `Transcripción de la consulta:\n\n${transcript}${labBlock}${contextBlock}`;

    const encoder = new TextEncoder();

    if (provider === "anthropic" || model.startsWith("claude-")) {
      const anthropicRes = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model,
          max_tokens: 2048,
          temperature: 0.2,
          system: systemPrompt,
          stream: true,
          messages: [{ role: "user", content: userContent }],
        }),
      });

      if (!anthropicRes.ok || !anthropicRes.body) {
        const detail = await anthropicRes.text();
        return NextResponse.json(
          { error: "Error de Anthropic al generar la nota.", detail },
          { status: anthropicRes.status }
        );
      }

      const sseReader = anthropicRes.body.getReader();
      const decoder = new TextDecoder();

      const readable = new ReadableStream({
        async start(controller) {
          let buffer = "";
          try {
            while (true) {
              const { done, value } = await sseReader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split("\n");
              buffer = lines.pop() ?? "";

              for (const line of lines) {
                if (!line.startsWith("data:")) continue;
                const jsonStr = line.slice(5).trim();
                if (!jsonStr || jsonStr === "[DONE]") continue;
                try {
                  const evt = JSON.parse(jsonStr) as {
                    type?: string;
                    delta?: { type?: string; text?: string };
                  };
                  if (
                    evt.type === "content_block_delta" &&
                    evt.delta?.text
                  ) {
                    controller.enqueue(encoder.encode(evt.delta.text));
                  }
                } catch {
                  // Ignorar eventos parciales
                }
              }
            }
          } catch (err) {
            controller.error(err);
          } finally {
            controller.close();
          }
        },
      });

      return new Response(readable, {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }

    const ai = new GoogleGenAI({ apiKey });
    const streamResult = await ai.models.generateContentStream({
      model,
      contents: userContent,
      config: {
        systemInstruction: systemPrompt,
        temperature: 0.2,
      },
    });

    const readable = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of streamResult) {
            if (chunk.text) {
              controller.enqueue(encoder.encode(chunk.text));
            }
          }
        } catch (err) {
          controller.error(err);
        } finally {
          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Error al generar el documento clínico.",
        detail: err instanceof Error ? err.message : "Error desconocido",
      },
      { status: 500 }
    );
  }
}
