import type { DocType } from "@/types/clinical";

export function buildClipboardPrompt(params: {
  docType: DocType;
  templateName: string;
  templatePrompt: string;
  transcript: string;
  labResults?: string;
  priorContext?: string;
  localFirstName?: string;
}): string {
  const {
    docType,
    templateName,
    templatePrompt,
    transcript,
    labResults,
    priorContext,
    localFirstName,
  } = params;

  const plainRule =
    "IMPORTANTE: La transcripción viene en flujo continuo sin etiquetas de hablante; discrimina rigurosamente entre el relato del paciente/acompañante y las preguntas o hallazgos del médico. PRIVACIDAD: Omite estrictamente cualquier nombre propio, apellido, RUT, teléfono o dirección que haya quedado en el texto; refiérete siempre como 'el paciente' o 'la paciente' para que el médico complete la identificación únicamente al pegar en AVIS o Rayen. FORMATO: Usa exclusivamente texto plano con títulos en MAYÚSCULAS y guiones (-). Prohibido usar símbolos Markdown (**, *, ###) o LaTeX. NO inventes datos no mencionados.";

  let headerInstruction = "";
  if (docType === "indicaciones") {
    const saludo = localFirstName?.trim()
      ? `Encabeza con: "Indicaciones para ${localFirstName.trim()}:"\n`
      : "";
    headerInstruction = `Eres un médico clínico empático. Redacta INDICACIONES PARA EL PACIENTE en español sencillo y claro.\n${saludo}${plainRule}\nSecciones: RESUMEN DE SU CONSULTA, MEDICAMENTOS INDICADOS, CUIDADOS Y MEDIDAS GENERALES, SIGNOS DE ALARMA.`;
  } else if (docType === "interconsulta") {
    headerInstruction = `Eres un médico clínico redactando una INTERCONSULTA DE DERIVACIÓN (MINSAL / APS Chile).\n${plainRule}\nSecciones: SOLICITUD DE INTERCONSULTA, MOTIVO DE DERIVACIÓN, ANTECEDENTES RELEVANTES, HALLAZGOS CLÍNICOS Y EXÁMENES, HIPÓTESIS DIAGNÓSTICA Y MANEJO INICIAL.`;
  } else {
    headerInstruction = `Eres un escribano médico experto en clínica ambulatoria chilena (MINSAL / APS).\nPlantilla (${templateName}): ${templatePrompt}\n${plainRule}\nEstructura: S: SUBJETIVO, O: OBJETIVO (solo lo referido, visto en cámara o en exámenes adjuntos), A: ANÁLISIS / HIPÓTESIS DIAGNÓSTICA, P: PLAN / INDICACIONES.`;
  }

  const blocks = [headerInstruction];

  if (priorContext?.trim()) {
    blocks.push(`CONTEXTO / EVOLUCIÓN PREVIA:\n${priorContext.trim()}`);
  }
  if (labResults?.trim()) {
    blocks.push(`EXÁMENES DE LABORATORIO / IMÁGENES:\n${labResults.trim()}`);
  }
  blocks.push(
    `TRANSCRIPCIÓN DE LA CONSULTA:\n${transcript.trim() || "(Sin transcripción aún)"}`
  );

  return blocks.join("\n\n---\n\n");
}
